import { NextRequest, NextResponse } from "next/server"
import { isRateLimited } from "@/lib/rate-limit"
import { getClientIp, isHoneypotFilled, isValidEmail, logBlocked, spamReason } from "@/lib/form-guard"
import { webinarDateISO } from "../../../../lib/webinar"

const FS_DOMAIN = "sora-team.myfreshworks.com"
const FS_TOKEN = process.env.FRESHSALES_API_KEY!
const AC_URL = process.env.AC_API_URL!
const AC_KEY = process.env.AC_API_KEY!

const FS_LEAD_SOURCE_WEBINAR = 202001095894
// TODO: confirmer le nom interne exact une fois le champ "Date webi" créé manuellement
// dans Freshsales (Réglages > Champs de contact > Nouveau champ > type Date).
const FS_DATE_WEBI_FIELD = "cf_date_webi"
const FS_TAG_WEBI_MARDI = "WEBI du mardi"

const AC_TAG_ID_WEBI_MARDI = "68" // "Webi du mardi - SSV"
const AC_FIELD_ID_DATE_WEBI = "13"

export async function POST(req: NextRequest) {
  // Anciens formulaires (Freshsales) : protection anti-robots ajoutée le 07/12/2026 (tâche 42).
  const ip = getClientIp(req)
  if (isRateLimited(ip)) {
    return NextResponse.json({ error: "Trop de tentatives, réessayez plus tard." }, { status: 429 })
  }
  const body = await req.json().catch(() => null)
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 })
  }
  if (isHoneypotFilled(body)) {
    logBlocked("webinar", "champ-piege", ip, typeof body.email === "string" ? body.email : "")
    return NextResponse.json({ ok: true })
  }
  const { firstName, lastName, email, phone } = body

  if (!email || !firstName) {
    return NextResponse.json({ error: "Champs requis manquants" }, { status: 400 })
  }
  if (typeof email !== "string" || !isValidEmail(email.trim())) {
    return NextResponse.json({ error: "Adresse e-mail invalide" }, { status: 400 })
  }
  const spam = spamReason({ firstName: String(firstName), lastName: typeof lastName === "string" ? lastName : "" })
  if (spam) {
    logBlocked("webinar", spam, ip, email)
    return NextResponse.json({ ok: true })
  }

  const dateWebi = webinarDateISO()
  const results: { freshsales?: string; activecampaign?: string } = {}

  try {
    const fsRes = await fetch(
      `https://${FS_DOMAIN}/crm/sales/api/contacts/upsert`,
      {
        method: "POST",
        headers: {
          Authorization: `Token token=${FS_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          contact: {
            first_name: firstName,
            last_name: lastName || "",
            email,
            mobile_number: phone || "",
            lead_source_id: FS_LEAD_SOURCE_WEBINAR,
            custom_field: {
              [FS_DATE_WEBI_FIELD]: dateWebi,
            },
          },
          unique_identifier: { emails: email },
        }),
      }
    )

    if (fsRes.ok) {
      const fsData = await fsRes.json()
      const contactId = fsData.contact?.id

      if (contactId) {
        await fetch(
          `https://${FS_DOMAIN}/crm/sales/api/contacts/${contactId}`,
          {
            method: "PUT",
            headers: {
              Authorization: `Token token=${FS_TOKEN}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              contact: { tags: [FS_TAG_WEBI_MARDI] },
            }),
          }
        )
      }
      results.freshsales = "ok"
    } else {
      results.freshsales = "error"
    }
  } catch {
    results.freshsales = "error"
  }

  try {
    const acRes = await fetch(`${AC_URL}/api/3/contact/sync`, {
      method: "POST",
      headers: {
        "Api-Token": AC_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contact: {
          email,
          firstName,
          lastName: lastName || "",
          phone: phone || "",
        },
      }),
    })

    if (acRes.ok) {
      const acData = await acRes.json()
      const contactId = acData.contact?.id

      if (contactId) {
        // Tag posé immédiatement, sans délai (ne bloque pas la redirection vers le Typeform).
        // L'ajout à la liste PROSPECTS n'est plus fait ici : une automatisation côté
        // ActiveCampaign, déclenchée par ce tag, s'en charge (avec son propre délai de 5s).
        await fetch(`${AC_URL}/api/3/contactTags`, {
          method: "POST",
          headers: {
            "Api-Token": AC_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contactTag: { contact: contactId, tag: AC_TAG_ID_WEBI_MARDI },
          }),
        })
      }

      if (contactId) {
        await fetch(`${AC_URL}/api/3/fieldValues`, {
          method: "POST",
          headers: {
            "Api-Token": AC_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fieldValue: { contact: contactId, field: AC_FIELD_ID_DATE_WEBI, value: dateWebi },
          }),
        })
      }
      results.activecampaign = "ok"
    } else {
      results.activecampaign = "error"
    }
  } catch {
    results.activecampaign = "error"
  }

  return NextResponse.json({ success: true, results, dateWebi })
}
