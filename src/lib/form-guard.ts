// Protection anti-robots commune à tous les formulaires du site (07/12/2026, tâche 42).
//
// Trois filets, du plus simple au plus fin, en plus du limiteur par IP (rate-limit.ts) :
// 1) champ piège invisible (site_web, honeypot, website) : un humain ne le remplit jamais ;
// 2) e-mail au format impossible : refusé avec un message, l'humain peut corriger ;
// 3) contenu typique des robots (lien ou balise dans un nom, nom démesuré, message bourré
//    de liens) : on répond « ok » sans rien envoyer, pour ne pas donner d'indice au robot.
//
// Volontairement prudent : aucun filtre sur l'alphabet, le pays ou le domaine de l'e-mail,
// pour ne jamais bloquer un vrai prospect. Chaque envoi écarté est tracé dans les logs Vercel
// avec le préfixe [form-guard].

import type { NextRequest } from "next/server"

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0].trim()
  return req.headers.get("x-real-ip") || "unknown"
}

const HONEYPOT_KEYS = ["site_web", "honeypot", "website"] as const

export function isHoneypotFilled(body: Record<string, unknown>): boolean {
  return HONEYPOT_KEYS.some((k) => typeof body[k] === "string" && (body[k] as string).trim() !== "")
}

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i

export function isValidEmail(email: string): boolean {
  return email.length <= 160 && EMAIL_RE.test(email)
}

const LINK_RE = /(https?:\/\/|www\.|<\s*\/?\s*[a-z]+|\[url|\.(ru|cn|xyz|top|click)\b)/i

/** Renvoie la raison si l'envoi ressemble à un robot, sinon null. */
export function spamReason(fields: { firstName?: string; lastName?: string; message?: string }): string | null {
  const names = [fields.firstName || "", fields.lastName || ""]
  for (const n of names) {
    if (LINK_RE.test(n)) return "lien-dans-le-nom"
    if (n.length > 80) return "nom-trop-long"
  }
  const msg = fields.message || ""
  const links = msg.match(/https?:\/\/|www\./gi)?.length || 0
  if (links >= 3) return "message-plein-de-liens"
  return null
}

export function logBlocked(route: string, reason: string, ip: string, email?: string) {
  // E-mail masqué dans les logs (seules les 2 premières lettres et le domaine restent).
  const masked = email ? email.replace(/^(.{2}).*@/, "$1***@") : ""
  console.warn("[form-guard]", JSON.stringify({ route, reason, ip, email: masked }))
}
