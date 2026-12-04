import type { MetadataRoute } from "next"

// Même adresse canonique que layout.tsx / sitemap.ts / structured-data.ts
// — avant, ce fichier retombait sur "sora-immobilier.com" (sans www) si
// jamais la variable d'environnement n'était pas définie, alors que
// layout.tsx retombait sur une URL de preview Vercel : deux adresses
// différentes pour le même site. Voir sitemap.ts pour le même correctif.
const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.sora-immobilier.com")

export default function robots(): MetadataRoute.Robots {
  return {
    // Moteurs de recherche et assistants IA (ChatGPT, Claude, Perplexity, Gemini,
    // Apple, Bing/Copilot) : autorisés explicitement à lire le site, pour que SORA
    // puisse être cité dans leurs réponses. Résumé pour les IA : /llms.txt
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/studio/", "/merci", "/merci/"],
      },
      {
        userAgent: [
          "GPTBot",
          "OAI-SearchBot",
          "ChatGPT-User",
          "ClaudeBot",
          "Claude-User",
          "Claude-SearchBot",
          "PerplexityBot",
          "Perplexity-User",
          "Google-Extended",
          "Applebot-Extended",
          "Bingbot",
        ],
        allow: "/",
        disallow: ["/api/", "/studio/", "/merci", "/merci/"],
      },
    ],
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
    host: siteUrl.origin,
  }
}
