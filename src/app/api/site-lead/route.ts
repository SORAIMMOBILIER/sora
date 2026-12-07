import { NextRequest, NextResponse } from "next/server"
import { isRateLimited } from "@/lib/rate-limit"
import { normalizePhone } from "@/lib/phone"
import { getClientIp, isHoneypotFilled, isValidEmail, logBlocked, spamReason } from "@/lib/form-guard"

// Formulaires du nouveau site (04/12/2026) : fenêtre « Recevoir le document »
// et page Contact. Les pages statiques de /public envoient ici leurs données
// (window.SORA_DOC_ENDPOINT = "/api/site-lead").
//
// 1) GHL, par l'API (variable GHL_API_TOKEN : jeton « Private Integration »
//    créé et saisi par Steven) : crée ou met à jour le contact, pose les tags,
//    remplit les champs, ajoute une note avec le message et crée la carte
//    « Setting leads Meta » à l'étape Nouveau Lead, attribuée à la setter.
//    Gratuit (pas de crédit Make, pas de fonction premium GHL).
//    Secours : si GHL_API_TOKEN est absent, envoi au webhook entrant
//    GHL_SITE_WEBHOOK_URL s'il existe.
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

function slugVilla(nom: string): string {
  return nom
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

// Tags validés par Steven le 04/12/2026 (01h45).
function computeTags(formType: string, document: string, villa: string, langueSite: string): string[] {
  // Langue du site sur lequel le lead a rempli le formulaire (pages /en/... = anglais)
  const tags = ["site-web", langueSite === "en" ? "ENGLISH" : "FRANÇAIS"]
  if (formType === "contact") {
    tags.push("site-contact")
    return tags
  }
  const doc = document.toLowerCase()
  if (doc.startsWith("fiche villa") || doc.startsWith("villa sheet")) {
    tags.push("site-fiche-villa")
    if (villa) tags.push(`villa-${slugVilla(villa)}`)
  } else if (doc.includes("serangan")) {
    tags.push("site-dossier-serangan")
  } else {
    tags.push("site-dossier-seseh")
  }
  return tags
}

// Tags ActiveCampaign. Chaque langue a ses propres tags déclencheurs, donc ses
// propres automatisations : FR = DOSSIER-SESEH, DOSSIER-SERANGAN, FICHE-VILLA ;
// EN = les mêmes avec -EN. ENGLISH / FRANÇAIS et villa-… servent au suivi.
function acTags(tags: string[]): string[] {
  const en = tags.includes("ENGLISH")
  const sfx = en ? "-EN" : ""
  const out: string[] = []
  if (tags.includes("site-dossier-seseh")) out.push(`DOSSIER-SESEH${sfx}`)
  if (tags.includes("site-dossier-serangan")) out.push(`DOSSIER-SERANGAN${sfx}`)
  if (tags.includes("site-fiche-villa")) out.push(`FICHE-VILLA${sfx}`)
  for (const t of tags) if (t.startsWith("villa-")) out.push(t)
  out.push(en ? "ENGLISH" : "FRANÇAIS")
  // Les tags de suivi d'abord, le tag déclencheur en dernier (le mail part à ce moment-là).
  return out.reverse()
}

// Fiches villas sur Drive (lien partagé), par langue. Validé le 04/12/2026.
const FICHES: Record<string, { fr: string; en: string; nomEn: string }> = {
  elegance: { fr: "1oOA0qxjx7s-V8QIL7eQI0QnGX1w6rC_3", en: "19n3xXLp8bLQcojtKAw4SHjKodTpwRDaY", nomEn: "Elegance" },
  prestige: { fr: "1hLGfsR7OA6Z92joB23SA-6EjuCtGVKL_", en: "19IWWjvQ5NuWJ8wVqSqJV4XXi5DlDTNUR", nomEn: "Prestige" },
  signature: { fr: "1C4pl0FcfIv3Nw3_ZOSVOuQqe8WbOtv6v", en: "1R8o1mu4OmVygW73GKP4-wf9gt-KN2nZr", nomEn: "Signature" },
  exception: { fr: "1wd2HNjqLhAFEm7OH6YYyQiCOxWs8lG_3", en: "1tTWflB3oeQ-qAH2xU4aB2RQQEFjTEfn5", nomEn: "Exception" },
  "green-river": { fr: "1qLbtnM8yka6MrWHUAK-yrOHLN0katUjn", en: "1db4CJR_5zIjROYeJQvwMAPX4XZOeHvgQ", nomEn: "Green River" },
}
// Champs personnalisés AC : %VILLA_DEMANDEE% et %LIEN_FICHE_VILLA% dans les mails.
const AC_FIELD_VILLA = "14"
const AC_FIELD_LIEN = "15"

function ficheVilla(villa: string, en: boolean): { nom: string; lien: string } | null {
  const f = FICHES[slugVilla(villa)]
  if (!f) return null
  return { nom: en ? f.nomEn : villa, lien: `https://drive.google.com/file/d/${en ? f.en : f.fr}/view` }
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

async function syncActiveCampaign(
  email: string,
  firstName: string,
  lastName: string,
  phone: string,
  tags: string[],
  villa: string,
) {
  const acUrl = process.env.AC_API_URL
  const acKey = process.env.AC_API_KEY
  if (process.env.AC_SITE_SYNC !== "on" || !acUrl || !acKey || !tags.length) return "off"
  const headers = { "Api-Token": acKey, "Content-Type": "application/json" }
  const fiche = villa ? ficheVilla(villa, tags.includes("ENGLISH")) : null
  const res = await postWithTimeout(`${acUrl}/api/3/contact/sync`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      contact: {
        email,
        firstName,
        lastName,
        phone,
        // Villa et lien remplis AVANT le tag, pour que le mail les affiche.
        ...(fiche ? { fieldValues: [{ field: AC_FIELD_VILLA, value: fiche.nom }, { field: AC_FIELD_LIEN, value: fiche.lien }] } : {}),
      },
    }),
  })
  if (!res.ok) return "error"
  const contactId = (await res.json())?.contact?.id
  if (!contactId) return "error"
  // Tags déjà posés sur le contact : AC ne relance une automatisation « tag ajouté »
  // que si le tag est nouveau. On retire donc d'abord le tag déclencheur s'il est
  // déjà là (ex. un lead qui demande une 2e fiche villa), pour que le mail reparte.
  const existing = await fetch(`${acUrl}/api/3/contacts/${contactId}/contactTags`, { headers })
  const contactTags: { id: string; tag: string }[] = existing.ok ? (await existing.json())?.contactTags || [] : []
  const declencheurs = /^(DOSSIER-SESEH|DOSSIER-SERANGAN|FICHE-VILLA)(-EN)?$/
  for (const name of tags) {
    const search = await fetch(`${acUrl}/api/3/tags?search=${encodeURIComponent(name)}`, { headers })
    const found = search.ok ? ((await search.json())?.tags || []).find((t: { tag?: string }) => t.tag === name) : null
    if (!found?.id) continue
    if (declencheurs.test(name)) {
      const deja = contactTags.find((ct) => String(ct.tag) === String(found.id))
      if (deja) await fetch(`${acUrl}/api/3/contactTags/${deja.id}`, { method: "DELETE", headers })
    }
    await fetch(`${acUrl}/api/3/contactTags`, {
      method: "POST",
      headers,
      body: JSON.stringify({ contactTag: { contact: contactId, tag: found.id } }),
    })
  }
  return "ok"
}

// ---- GHL ----
const GHL_API = "https://services.leadconnectorhq.com"
const GHL_LOCATION = "ezmtOjPLa3NhQc4BASYF"
const SETTING_PIPELINE = "MS0xHCMwGBGfuVLjZoS5"
const STAGE_NOUVEAU_LEAD = "81f44b6d-e8ff-4454-8c3e-24def1403cd0"
// Setter qui reçoit les nouveaux leads (même attribution que les leads Meta).
const SETTER_USER_ID = process.env.GHL_SETTER_USER_ID || "QK8XjxXbo8Aed3dQlnZU"

// Identifiants des champs personnalisés GHL (créés le 04/12/2026).
const CF: Record<string, string> = {
  document_demande: "p1yCo839lxVqoC56YsvM",
  lot_demande: "6IrDC5vt0q16EKpcFilK",
  message_du_site: "isluPGmsPXw2j2atNTIr",
  projet_declare: "xoLePZ3xKvE72lZNbcev",
  profil_icp: "jyyqYPgAEqjCOYz0Xh4c",
  source_1re_visite: "KkWVlZ0g4XIflsXjs4uF",
  type_1re_visite: "cKLrMoFGFpGrWcIhxIGd",
  campagne_1re_visite: "rQ3LOjKIP30Wy458sosT",
  annonce_1re_visite: "yuDGAqNPhUe62b6Bf6Gr",
  mot_cle_pub: "0ZrkiavFfZ6VSdVzj9km",
  source_derniere_visite: "aqqhdPr2zQpdveHJ35SM",
  type_derniere_visite: "MJbQz6kX7oSDE4lb1vnE",
  campagne_derniere_visite: "7EkDzgzKSpgaiMLBBa5g",
  site_origine: "qXJNknJpIYiHABvk8ODh",
  page_entree: "IVMcNkMS8yJRJPu62p5l",
  page_formulaire: "IxCmiEsqmtHvjNL8NHBr",
  parcours: "Ge7DgC4BR7f3FClMDtvw",
  nb_visites: "gwHp3ufuNHvO5UFAUkEX",
  nb_pages_vues: "HkVZ7fZjmzda6RLfY9o3",
  gclid: "5TboWxr3d1mem8F6Usqq",
  fbc: "W2LXYej1eDzOZEVPsOP2",
  fbp: "D2eobxq6MUtwiyvVa85K",
  details_techniques: "qVYtz3U2W6fn5c6Ii7LQ",
}
const CF_OPP_PRODUIT = "5h3xHawltTSGRlBz6IYe"
const PRODUITS = ["Élégance", "Prestige", "Signature", "Exception", "Green River"]

async function ghl(path: string, token: string, method: string, body?: unknown) {
  const res = await postWithTimeout(`${GHL_API}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Version: "2021-07-28",
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

async function sendToGhlApi(token: string, p: Record<string, string>, tags: string[]): Promise<string> {
  const customFields = Object.entries(CF)
    .filter(([k]) => p[k])
    .map(([k, id]) => ({ id, fieldValue: p[k] }))

  const up = await ghl("/contacts/upsert", token, "POST", {
    locationId: GHL_LOCATION,
    firstName: p.first_name,
    lastName: p.last_name,
    email: p.email,
    phone: p.phone,
    source: "Site web",
    customFields,
  })
  const contactId: string | undefined = up.data?.contact?.id
  if (!up.ok || !contactId) return `error-contact-${up.status}`
  const isNew = up.data?.new === true

  // Tags ajoutés sans retirer ceux déjà présents.
  await ghl(`/contacts/${contactId}/tags`, token, "POST", { tags })
  if (isNew) await ghl(`/contacts/${contactId}`, token, "PUT", { assignedTo: SETTER_USER_ID })

  const noteLines = [
    `Demande depuis le site : ${p.form_type === "contact" ? "page Contact" : p.document_demande || "document"}`,
    p.villa ? `Villa : ${p.villa}${p.lot_demande ? ` (lot ${p.lot_demande})` : ""}` : "",
    p.projet_declare ? `Projet : ${p.projet_declare}` : "",
    p.message_du_site ? `Message : ${p.message_du_site}` : "",
    p.profil_icp ? `Profil : ${p.profil_icp}` : "",
    p.parcours ? `Parcours : ${p.parcours}` : "",
  ].filter(Boolean)
  await ghl(`/contacts/${contactId}/notes`, token, "POST", { body: noteLines.join("\n") })

  // Carte Setting : seulement si le contact n'en a pas déjà une ouverte.
  const search = await ghl(
    `/opportunities/search?location_id=${GHL_LOCATION}&contact_id=${contactId}&pipeline_id=${SETTING_PIPELINE}&status=open`,
    token,
    "GET",
  )
  const hasOpen = Array.isArray(search.data?.opportunities) && search.data.opportunities.length > 0
  if (!hasOpen) {
    const produit = PRODUITS.find((x) => x.toLowerCase() === (p.villa || "").toLowerCase())
    const opp = await ghl("/opportunities/", token, "POST", {
      pipelineId: SETTING_PIPELINE,
      pipelineStageId: STAGE_NOUVEAU_LEAD,
      locationId: GHL_LOCATION,
      contactId,
      status: "open",
      source: "Site web",
      name: `${p.first_name} ${p.last_name}`.trim(),
      assignedTo: SETTER_USER_ID,
      ...(produit ? { customFields: [{ id: CF_OPP_PRODUIT, fieldValue: produit }] } : {}),
    })
    if (!opp.ok) return `error-opportunity-${opp.status}`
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
  if (isHoneypotFilled(body)) {
    logBlocked("site-lead", "champ-piege", ip, str(body.email, 160))
    return NextResponse.json({ ok: true })
  }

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
  if (!isValidEmail(email)) {
    return NextResponse.json({ ok: false, error: "Adresse e-mail invalide." }, { status: 400 })
  }
  const spam = spamReason({ firstName, lastName, message: str(body.message, 3000) })
  if (spam) {
    logBlocked("site-lead", spam, ip, email)
    return NextResponse.json({ ok: true })
  }

  const langueSite = str(body.langue_site, 5) === "en" ? "en" : "fr"
  const tags = computeTags(formType, document, villa, langueSite)
  const now = new Date().toISOString()

  const details = [
    `appareil: ${str(body.appareil, 40)}`,
    `langue du site: ${langueSite === "en" ? "anglais" : "français"}`,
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

  let ghlStatus = "missing"
  const token = process.env.GHL_API_TOKEN
  const webhookUrl = process.env.GHL_SITE_WEBHOOK_URL
  try {
    if (token) {
      ghlStatus = await sendToGhlApi(token, payload as Record<string, string>, tags)
    } else if (webhookUrl) {
      const res = await postWithTimeout(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      ghlStatus = res.ok ? "ok" : `error-${res.status}`
    } else {
      console.error("[site-lead] Ni GHL_API_TOKEN ni GHL_SITE_WEBHOOK_URL")
    }
  } catch (err) {
    console.error("[site-lead] Échec de l'envoi à GHL", err)
    ghlStatus = "error"
  }
  if (ghlStatus !== "ok") console.error("[site-lead] GHL:", ghlStatus)

  let ac = "off"
  try {
    ac = await syncActiveCampaign(email, firstName, lastName, phone, acTags(tags), villa)
  } catch (err) {
    console.error("[site-lead] Échec ActiveCampaign", err)
    ac = "error"
  }

  if (ghlStatus !== "ok") {
    return NextResponse.json({ ok: false, ghl: ghlStatus, ac }, { status: 502 })
  }
  return NextResponse.json({ ok: true, ghl: ghlStatus, ac })
}
