import type { MetadataRoute } from "next"
import { sanityFetch } from "../../sanity/lib/fetch"
import { SITEMAP_POSTS_QUERY } from "../../sanity/lib/queries"

export const revalidate = 3600

type ChangeFrequency = NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>

type StaticRoute = {
  path: string
  changeFrequency: ChangeFrequency
  priority: number
}

type CmsRoute = {
  slug?: string
  updatedAt?: string
}

// Même adresse canonique que layout.tsx / robots.ts / structured-data.ts
const siteUrl = new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://www.sora-immobilier.com")

// Nouveau site (04/12/2026) : pages HTML statiques servies depuis /public
// (voir next.config.ts, rewrites). Les pages des pubs Meta restent hors
// sitemap (noindex), comme avant.
const staticRoutes: StaticRoute[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/seseh", changeFrequency: "weekly", priority: 0.9 },
  { path: "/seseh-maison", changeFrequency: "monthly", priority: 0.8 },
  { path: "/seseh-revenus", changeFrequency: "monthly", priority: 0.8 },
  { path: "/methode", changeFrequency: "monthly", priority: 0.7 },
  { path: "/equipe", changeFrequency: "monthly", priority: 0.7 },
  { path: "/garanties", changeFrequency: "monthly", priority: 0.7 },
  { path: "/temoignages", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.6 },
  { path: "/ressources", changeFrequency: "monthly", priority: 0.6 },
  { path: "/calculateur", changeFrequency: "monthly", priority: 0.6 },
  { path: "/projet-serangan", changeFrequency: "monthly", priority: 0.7 },
  { path: "/realisation-canggu", changeFrequency: "monthly", priority: 0.6 },
  { path: "/realisation-pererenan", changeFrequency: "monthly", priority: 0.6 },
  { path: "/realisation-uluwatu", changeFrequency: "monthly", priority: 0.6 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.6 },
  { path: "/conventions-fiscales-indonesie", changeFrequency: "monthly", priority: 0.5 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.5 },
  { path: "/mentions-legales", changeFrequency: "yearly", priority: 0.2 },
  { path: "/confidentialite", changeFrequency: "yearly", priority: 0.2 },
]

function toUrl(path: string) {
  return new URL(path, siteUrl).toString()
}

function cleanSlug(slug?: string) {
  return slug?.replace(/^\/+|\/+$/g, "")
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let posts: CmsRoute[] = []
  try {
    posts = await sanityFetch<CmsRoute[]>({ query: SITEMAP_POSTS_QUERY, tags: ["post"] })
  } catch {
    posts = []
  }

  return [
    ...staticRoutes.flatMap((route) => {
      const EN: Record<string, string> = { "/blog": "/en/blog", "/calculateur": "/en/calculator", "/confidentialite": "/en/privacy", "/contact": "/en/contact", "/conventions-fiscales-indonesie": "/en/indonesia-tax-treaties", "/equipe": "/en/team", "/espace-client": "/en/client-area", "/faq": "/en/faq", "/garanties": "/en/guarantees", "/mentions-legales": "/en/legal-notice", "/methode": "/en/approach", "/projet-serangan": "/en/serangan-project", "/realisation-canggu": "/en/canggu-oasis", "/realisation-pererenan": "/en/pererenan-villas", "/realisation-uluwatu": "/en/uluwatu-ocean-view", "/ressources": "/en/resources", "/seseh-maison": "/en/seseh-home", "/seseh-revenus": "/en/seseh-income", "/seseh": "/en/seseh", "/temoignages": "/en/testimonials" }
      const en = route.path === "/" ? "/en" : EN[route.path] ?? `/en${route.path}`
      const languages = { fr: toUrl(route.path), en: toUrl(en) }
      return [
        { url: toUrl(route.path), lastModified: new Date(), changeFrequency: route.changeFrequency, priority: route.priority, alternates: { languages } },
        { url: toUrl(en), lastModified: new Date(), changeFrequency: route.changeFrequency, priority: route.priority, alternates: { languages } },
      ]
    }),
    // Anciens articles du blog (Sanity), toujours en ligne sur /blog/<slug>.
    ...posts.flatMap((post) => {
      const slug = cleanSlug(post.slug)
      if (!slug) return []
      return {
        url: toUrl(`/blog/${slug}`),
        lastModified: post.updatedAt ? new Date(post.updatedAt) : new Date(),
        changeFrequency: "monthly" as const,
        priority: 0.5,
      }
    }),
  ]
}
