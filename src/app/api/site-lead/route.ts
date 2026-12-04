import { NextRequest, NextResponse } from "next/server"
import { isRateLimited } from "@/lib/rate-limit"
import { normalizePhone } from "@/lib/phone"

// Formulaires du nouveau site (04/12/2026) : fenêtre « Recevoir le document »
// et page Contact. Les pages statiques de /public envoient ici leurs données
// (window.SORA_DOC_ENDPOINT = "/api/site-lead").
//
// 1) GHL : envoi au webhook entrant d'une automatisation GHL (variable
//    GHL_SITE_WEBHOOK_URL). C'est GHL qui crée ou met à jour le contact, pose
//    les tags, remplit les champs et crée la carte « Setting leads Meta ».
// 2) ActiveCampaign : seulement si AC_SITE_SYNC vaut "on". Crée ou met à jour
//    le contact et pose les tags (DOSSIER-SESEH, DOSSIER-SERANGAN, villa-…)
//    qui déclenchent les e-mails d'envoi des documents. Désactivé par défaut
//    tant que les nouveaux e-mails ne sont pas en place dans AC.
//
// Aucune clé n'est écrite ici : tout passe par les variables d'environnement
// Vercel, saisies par Steven.

const WEBHOOK_TIMEOUT_MS = 4000

type Body = Record<string, unknown>

function str(v: unknown, max = 500): string {
  if (typeof v !== "string") return ""
  return v.trim().slice(0, max)
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0].trim()
  return req.headers.get("x-real-ip") || "unknown"
}

function slugVilla(nom: string): string {
  return nom
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

// Tags validés par Steven le 04/12/2026 (01h45).
function computeTags(formType: string, document: string, villa: string): string[] {
  const tags = ["site-web"]
  if (formType === "contact") {
    tags.push("site-contact")
    return tags
  }
  const doc = document.toLowerCase()
  if (doc.startsWith("fiche villa")) {
    tags.push("site-fiche-villa")
    if (villa) tags.push(`villa-${slugVilla(villa)}`)
  } else if (doc.includes("serangan")) {
    tags.push("site-dossier-serangan")
  } else {
    tags.push("site-dossier-seseh")
  }
  return tags
}

function acTags(tags: string[]): string[] {
  const out: string[] = []
  if (tags.includes("site-dossier-seseh")) out.push("DOSSIER-SESEH")
  if (tags.includes("site-dossier-serangan")) out.push("DOSSIER-SERANGAN")
  for (const t of tags) if (t.startsWith("villa-")) out.push(t)
  return out
}

async function postWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timeout)
  }
}

async function syncActiveCampaign(email: string, firstName: string, lastName: string, phone: string, tags: string[]) {
  const acUrl = process.env.AC_API_URL
  const acKey = process.env.AC_API_KEY
  if (process.env.AC_SITE_SYNC !== "on" || !acUrl || !acKey || !tags.length) return "off"
  const headers = { "Api-Token": acKey, "Content-Type": "application/json" }
  const res = await postWithTimeout(`${acUrl}/api/3/contact/sync`, {
    method: "POST",
    headers,
    body: JSON.stringify({ contact: { email, firstName, lastName, phone } }),
  })
  if (!res.ok) return "error"
  const contactId = (await res.json())?.contact?.id
  if (!contactId) return "error"
  for (const name of tags) {
    const search = await fetch(`${acUrl}/api/3/tags?search=${encodeURIComponent(name)}`, { headers })
    const found = search.ok ? ((await search.json())?.tags || []).find((t: { tag?: string }) => t.tag === name) : null
    if (!found?.id) continue
    await fetch(`${acUrl}/api/3/contactTags`, {
      method: "POST",
      headers,
      body: JSON.stringify({ contactTag: { contact: contactId, tag: found.id } }),
    })
  }
  return "ok"
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req)
  if (isRateLimited(ip)) {
    return NextResponse.json({ ok: false, error: "Trop de tentatives, réessayez plus tard." }, { status: 429 })
  }

  const body = (await req.json().catch(() => null)) as Body | null
  if (!body) return NextResponse.json({ ok: false, error: "Requête invalide." }, { status: 400 })

  // Champ anti-robots invisible : un humain ne le remplit jamais.
  if (str(body.site_web)) return NextResponse.json({ ok: true })

  const firstName = str(body.prenom, 80)
  const lastName = str(body.nom, 80)
  const email = str(body.email, 160).toLowerCase()
  const phone = str(body.tel, 40) ? normalizePhone(str(body.tel, 40)) : ""
  const formType = str(body.form_type, 20) === "contact" ? "contact" : "document"
  const document = str(body.document, 120)
  const villa = str(body.villa, 60)

  if (!firstName || !email || !phone) {
    return NextResponse.json({ ok: false, error: "Champs requis manquants." }, { status: 400 })
  }

  const tags = computeTags(formType, document, villa)
  const now = new Date().toISOString()

  const details = [
    `appareil: ${str(body.appareil, 40)}`,
    `langue: ${str(body.langue, 40)}`,
    `fuseau: ${str(body.fuseau, 60)}`,
    `date d'envoi: ${str(body.date_envoi, 40) || now}`,
    `ga_client_id: ${str(body.ga_client_id, 60)}`,
    `msclkid: ${str(body.msclkid, 200)}`,
    `support 1re visite: ${str(body.support_premiere, 80)}`,
    `support dernière visite: ${str(body.support_derniere, 80)}`,
    `date 1re visite: ${str(body.date_premiere_visite, 40)}`,
  ].join("\n")

  const payload = {
    first_name: firstName,
    last_name: lastName,
    email,
    phone,
    source: "Site web",
    form_type: formType,
    tags: tags.join(","),
    document_demande: document,
    villa,
    produit: villa,
    lot_demande: str(body.lot, 20),
    projet_declare: str(body.projet, 200),
    message_du_site: str(body.message, 3000),
    profil_icp: ["ICP A", "ICP B"].includes(str(body.profil_icp, 10)) ? str(body.profil_icp, 10) : "",
    source_1re_visite: str(body.source_premiere, 120),
    type_1re_visite: str(body.support_premiere, 80),
    campagne_1re_visite: str(body.campagne_premiere, 200),
    annonce_1re_visite: str(body.annonce_premiere, 200),
    mot_cle_pub: str(body.mot_cle_premiere, 200) || str(body.mot_cle_derniere, 200),
    source_derniere_visite: str(body.source_derniere, 120),
    type_derniere_visite: str(body.support_derniere, 80),
    campagne_derniere_visite: str(body.campagne_derniere, 200),
    site_origine: str(body.referent_premiere, 300),
    page_entree: str(body.page_entree_premiere, 400),
    page_formulaire: str(body.page_formulaire, 120) || str(body.page, 120),
    parcours: str(body.parcours, 2000),
    nb_visites: str(body.nb_visites, 10),
    nb_pages_vues: str(body.nb_pages_vues, 10),
    gclid: str(body.gclid, 300),
    fbc: str(body.fbc, 300),
    fbp: str(body.fbp, 300),
    fbclid: str(body.fbclid, 300),
    details_techniques: details,
    submitted_at: now,
  }

  console.log("[site-lead]", JSON.stringify({ email, formType, tags, document }))

  let ghl = "missing"
  const webhookUrl = process.env.GHL_SITE_WEBHOOK_URL
  if (webhookUrl) {
    try {
      const res = await postWithTimeout(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      ghl = res.ok ? "ok" : `error-${res.status}`
    } catch (err) {
      console.error("[site-lead] Échec de l'envoi à GHL", err)
      ghl = "error"
    }
  } else {
    console.error("[site-lead] Variable GHL_SITE_WEBHOOK_URL manquante")
  }

  let ac = "off"
  try {
    ac = await syncActiveCampaign(email, firstName, lastName, phone, acTags(tags))
  } catch (err) {
    console.error("[site-lead] Échec ActiveCampaign", err)
    ac = "error"
  }

  if (ghl !== "ok") {
    return NextResponse.json({ ok: false, ghl, ac }, { status: 502 })
  }
  return NextResponse.json({ ok: true, ghl, ac })
}
