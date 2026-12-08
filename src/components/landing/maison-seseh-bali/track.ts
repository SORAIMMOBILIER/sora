// Petit helper partagé pour les events personnalisés Meta Pixel de cette
// landing page. Le pixel de base (fbq('init', ...) + PageView) est déjà
// chargé site-wide par src/components/layout/cookie-banner.tsx, hérité
// du layout racine — rien à réinjecter ici, on se contente d'appeler fbq.

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void
    dataLayer?: Record<string, unknown>[]
  }
}

export function trackCustom(eventName: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined") return
  window.fbq?.("trackCustom", eventName, params)
}

export function trackCtaClick(section: string, page: string = "maison-seseh-bali") {
  trackCustom("LP_CTAClick", { page, section })
}

// Event standard Meta "Lead" (pas trackCustom), déclenché à chaque envoi
// réussi du questionnaire. window.fbq est absent hors production (voir
// cookie-banner.tsx) : l'appel optionnel (?.) ne fait alors rien, sans
// erreur — le questionnaire continue normalement (webhook compris).
export function trackLead(contentName: "LP-A" | "LP-B", contentCategory: string | null) {
  if (typeof window === "undefined") return
  window.fbq?.("track", "Lead", { content_name: contentName, content_category: contentCategory })
  // Même signal que les pages statiques (« generate_lead » dans le dataLayer de GTM),
  // pour que Google Analytics et Google Ads comptent aussi les leads des pages A et B
  // (demande de Steven, 08/12/2026).
  window.dataLayer = window.dataLayer || []
  window.dataLayer.push({ event: "generate_lead", form_type: contentName, page_path: window.location.pathname })
}
