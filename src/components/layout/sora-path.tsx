"use client"

// Parcours du visiteur (règle ICP, Steven 07/12/2026).
// Les pages statiques notent chaque page vue dans localStorage « sora_trk ».
// Les pages leadgen Next (maison-seseh-bali = ICP A, villa-seseh-bali = ICP B)
// ne le faisaient pas : ce composant y ajoute la même trace, au même format,
// pour que la règle « a vu les pages A et B » fonctionne partout.

import { useEffect } from "react"

const K = "sora_trk"
const P = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id", "gclid", "gbraid", "wbraid", "fbclid", "msclkid", "li_fat_id", "ttclid"]

type Touch = Record<string, string>

function chan(h: Touch, rf: string): { src: string; med: string } {
  if (h.gclid || h.gbraid || h.wbraid) return { src: h.utm_source || "google", med: h.utm_medium || "cpc" }
  if (h.fbclid && !h.utm_source) return { src: /instagram/.test(rf) ? "instagram" : "facebook", med: "social" }
  if (h.utm_source) return { src: h.utm_source, med: h.utm_medium || "(non précisé)" }
  if (!rf) return { src: "(direct)", med: "(aucun)" }
  const d = rf.split("/")[0]
  if (/google\.|bing\.|duckduckgo|qwant|ecosia|yahoo\.|yandex|baidu/.test(d)) return { src: d.replace(/^www\./, "").split(".")[0], med: "organic" }
  if (/chatgpt|openai|perplexity|claude\.ai|gemini|copilot|mistral/.test(d)) return { src: d.replace(/^www\./, ""), med: "ia" }
  if (/facebook|instagram|linkedin|lnkd|t\.co|twitter|x\.com|youtube|tiktok|whatsapp|wa\.me|pinterest/.test(d)) return { src: d.replace(/^(www|l|m|lm)\./, ""), med: "social" }
  return { src: d.replace(/^www\./, ""), med: "referral" }
}

export default function SoraPath({ page }: { page: string }) {
  useEffect(() => {
    try {
      if ((window as unknown as { SORA_CONSENT?: boolean }).SORA_CONSENT === false) return
      const now = new Date().toISOString()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      let s: any = {}
      try { s = JSON.parse(localStorage.getItem(K) || "{}") || {} } catch { s = {} }
      const q = new URLSearchParams(location.search)
      const hit: Touch = {}
      let has = false
      P.forEach((p) => { const v = q.get(p); if (v) { hit[p] = v.slice(0, 200); has = true } })
      let ref = ""
      try { const r = document.referrer ? new URL(document.referrer) : null; if (r && r.hostname !== location.hostname) ref = r.hostname + r.pathname } catch {}
      let touch: Touch | null = null
      if (has || ref) {
        const c = chan(hit, ref)
        touch = { source: c.src, medium: c.med, campaign: hit.utm_campaign || "", term: hit.utm_term || "", content: hit.utm_content || "", gclid: hit.gclid || hit.gbraid || hit.wbraid || "", fbclid: hit.fbclid || "", msclkid: hit.msclkid || "", referrer: ref, landing: page + (location.search ? location.search.slice(0, 300) : ""), date: now }
      }
      if (!s.first) {
        s.first = touch || { source: "(direct)", medium: "(aucun)", campaign: "", term: "", content: "", gclid: "", fbclid: "", msclkid: "", referrer: "", landing: page, date: now }
        s.visits = 0; s.pages = 0; s.path = []
      }
      if (touch) s.last = touch
      if (!s.last) s.last = s.first
      const lastSeen = s.seen ? Date.parse(s.seen) : 0
      if (!lastSeen || Date.now() - lastSeen > 30 * 60 * 1000) s.visits = (s.visits || 0) + 1
      s.seen = now
      s.pages = (s.pages || 0) + 1
      s.path = (s.path || []).concat(page).slice(-20)
      if (hit.fbclid) s.fbc = "fb.1." + Date.now() + "." + hit.fbclid
      localStorage.setItem(K, JSON.stringify(s))
    } catch {}
  }, [page])
  return null
}
