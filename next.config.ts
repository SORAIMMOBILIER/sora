import { withSentryConfig } from "@sentry/nextjs";
import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 750, 828, 1080, 1200, 1440, 1920, 2560, 3200, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384, 512, 640, 750],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      { protocol: "https", hostname: "cdn.sanity.io" },
    ],
  },
  async headers() {
    return [
      {
        source: "/((?!studio).*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      // Landing page Meta "maison-seseh-bali" : cachée, campagnes payantes
      // uniquement. En-tête en plus de la balise <meta robots> posée par
      // generateMetadata (robots: {index:false, follow:false}) — ceinture
      // et bretelles pour qu'aucun moteur ne l'indexe. Ne jamais lister ces
      // deux adresses dans robots.txt (ça reviendrait à les rendre publiques).
      {
        source: "/maison-seseh-bali",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/en/home-seseh-bali",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      // Page cachée « immersion privée à Bali » (voyage investisseurs février 2027) :
      // envoyée seulement aux invités choisis, jamais liée depuis le site,
      // hors sitemap, noindex (balise meta + en-tête). Accord de Gab (08/12/2026).
      {
        source: "/immersion-bali",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
      {
        source: "/immersion-bali/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
      // Landing page Meta "villa-seseh-bali" (page B) : même traitement.
      {
        source: "/villa-seseh-bali",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: "/en/villa-seseh-bali",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  async redirects() {
    return [
      // --- Anciennes redirections conservées ---
      { source: "/vsl", destination: "/seseh", permanent: true },
      { source: "/webinaire", destination: "/", permanent: true },
      // Anciennes pages webinaire (Typeform + Calendly) supprimées le 08/12/2026 sur décision de Steven : leurs adresses renvoient vers l'accueil.
      { source: "/replay", destination: "/", permanent: true },
      { source: "/SSV/allez-plus-loin", destination: "/", permanent: true },
      { source: "/SSV/allez-plus-loins", destination: "/", permanent: true },
      { source: "/aller-plus-loin", destination: "/", permanent: true },
      { source: "/lgen-contact", destination: "https://wa.me/33756282553?text=Bonjour%2C%20je%20suis%20int%C3%A9ress%C3%A9%20par%20un%20projet%20d%27investissement%20%C3%A0%20Bali%2C%20j%27aimerais%20en%20savoir%20plus%20sur%20ce%20que%20vous%20avez%20%C3%A0%20proposer", permanent: true },
      // --- Nouveau site (04/12/2026) : anciennes adresses vers les nouvelles pages ---
      { source: "/fondateurs", destination: "/equipe", permanent: true },
      { source: "/fonctionnement", destination: "/methode", permanent: true },
      { source: "/partenaires", destination: "/contact", permanent: true },
      { source: "/villas-ssv", destination: "/seseh", permanent: true },
      { source: "/realisations/seseh", destination: "/seseh", permanent: true },
      { source: "/realisations/seseh/:villa", destination: "/seseh#villas", permanent: true },
      { source: "/realisations/serangan", destination: "/projet-serangan", permanent: true },
      { source: "/realisations/canggu", destination: "/realisation-canggu", permanent: true },
      { source: "/realisations/uluwatu", destination: "/realisation-uluwatu", permanent: true },
      { source: "/realisations/canggu-residence-2024", destination: "/realisation-pererenan", permanent: true },
      { source: "/realisations", destination: "/#projets", permanent: true },
      { source: "/realisations/:path*", destination: "/#projets", permanent: true },
      { source: "/ebook", destination: "/", permanent: true },
      { source: "/masterclass", destination: "/", permanent: true },
      { source: "/events", destination: "/", permanent: true },
      { source: "/events/:path*", destination: "/", permanent: true },
      { source: "/live-ssv", destination: "/", permanent: true },
      { source: "/live-SSV", destination: "/", permanent: true },
      // Adresses .html de l'aperçu vers les adresses propres
      { source: "/index.html", destination: "/", permanent: true },
      { source: "/:page(blog|calculateur|confidentialite|contact|conventions-fiscales-indonesie|equipe|espace-client|faq|garanties|mentions-legales|methode|projet-serangan|realisation-canggu|realisation-pererenan|realisation-uluwatu|ressources|seseh-maison|seseh-revenus|seseh|temoignages).html", destination: "/:page", permanent: true },
      // Anglais (04/12/2026) : version anglaise complète sous /en/...
      { source: "/en/index.html", destination: "/en", permanent: true },
      { source: "/en/:page(blog|calculator|privacy|contact|indonesia-tax-treaties|team|client-area|faq|guarantees|legal-notice|approach|serangan-project|canggu-oasis|pererenan-villas|uluwatu-ocean-view|resources|seseh-home|seseh-income|seseh|testimonials).html", destination: "/en/:page", permanent: true },
      { source: "/en/founders", destination: "/en/team", permanent: true },
      { source: "/en/calculateur", destination: "/en/calculator", permanent: true },
      { source: "/en/confidentialite", destination: "/en/privacy", permanent: true },
      { source: "/en/conventions-fiscales-indonesie", destination: "/en/indonesia-tax-treaties", permanent: true },
      { source: "/en/equipe", destination: "/en/team", permanent: true },
      { source: "/en/espace-client", destination: "/en/client-area", permanent: true },
      { source: "/en/garanties", destination: "/en/guarantees", permanent: true },
      { source: "/en/mentions-legales", destination: "/en/legal-notice", permanent: true },
      { source: "/en/methode", destination: "/en/approach", permanent: true },
      { source: "/en/projet-serangan", destination: "/en/serangan-project", permanent: true },
      { source: "/en/realisation-canggu", destination: "/en/canggu-oasis", permanent: true },
      { source: "/en/realisation-pererenan", destination: "/en/pererenan-villas", permanent: true },
      { source: "/en/realisation-uluwatu", destination: "/en/uluwatu-ocean-view", permanent: true },
      { source: "/en/ressources", destination: "/en/resources", permanent: true },
      { source: "/en/seseh-maison", destination: "/en/seseh-home", permanent: true },
      { source: "/en/seseh-revenus", destination: "/en/seseh-income", permanent: true },
      { source: "/en/temoignages", destination: "/en/testimonials", permanent: true },
      // Anciennes adresses anglaises de l'ancien site : articles vers le blog FR (pas encore d'articles EN),
      // le reste vers la page d'accueil anglaise.
      { source: "/en/blog/:slug*", destination: "/blog/:slug*", permanent: false },
      { source: "/en/:path((?!(?:blog|calculator|privacy|contact|indonesia-tax-treaties|team|client-area|faq|guarantees|legal-notice|approach|serangan-project|canggu-oasis|pererenan-villas|uluwatu-ocean-view|resources|seseh-home|seseh-income|seseh|testimonials|home-seseh-bali|villa-seseh-bali|index\\.html)$).+)", destination: "/en", permanent: true },
    ];
  },
  // Le français n'a pas de préfixe (URLs actuelles inchangées) ; /en/...
  // sert exactement les mêmes fichiers de page, sans aucun [locale] dans
  // l'arborescence — le middleware pose le cookie de langue avant que ça
  // n'arrive ici.
  async rewrites() {
    return {
      // Nouveau site (04/12/2026) : pages HTML statiques dans /public,
      // servies sous des adresses propres (sans .html).
      beforeFiles: [
        { source: "/", destination: "/index.html" },
        { source: "/blog", destination: "/blog.html" },
        { source: "/calculateur", destination: "/calculateur.html" },
        { source: "/confidentialite", destination: "/confidentialite.html" },
        { source: "/contact", destination: "/contact.html" },
        { source: "/conventions-fiscales-indonesie", destination: "/conventions-fiscales-indonesie.html" },
        { source: "/equipe", destination: "/equipe.html" },
        { source: "/espace-client", destination: "/espace-client.html" },
        { source: "/faq", destination: "/faq.html" },
        { source: "/garanties", destination: "/garanties.html" },
        { source: "/mentions-legales", destination: "/mentions-legales.html" },
        { source: "/methode", destination: "/methode.html" },
        { source: "/projet-serangan", destination: "/projet-serangan.html" },
        { source: "/realisation-canggu", destination: "/realisation-canggu.html" },
        { source: "/realisation-pererenan", destination: "/realisation-pererenan.html" },
        { source: "/realisation-uluwatu", destination: "/realisation-uluwatu.html" },
        { source: "/ressources", destination: "/ressources.html" },
        { source: "/seseh-maison", destination: "/seseh-maison.html" },
        { source: "/seseh-revenus", destination: "/seseh-revenus.html" },
        { source: "/seseh", destination: "/seseh.html" },
        { source: "/temoignages", destination: "/temoignages.html" },
        { source: "/immersion-bali", destination: "/immersion-bali/index.html" },
        { source: "/en", destination: "/en/index.html" },
        { source: "/en/blog", destination: "/en/blog.html" },
        { source: "/en/calculator", destination: "/en/calculator.html" },
        { source: "/en/privacy", destination: "/en/privacy.html" },
        { source: "/en/contact", destination: "/en/contact.html" },
        { source: "/en/indonesia-tax-treaties", destination: "/en/indonesia-tax-treaties.html" },
        { source: "/en/team", destination: "/en/team.html" },
        { source: "/en/client-area", destination: "/en/client-area.html" },
        { source: "/en/faq", destination: "/en/faq.html" },
        { source: "/en/guarantees", destination: "/en/guarantees.html" },
        { source: "/en/legal-notice", destination: "/en/legal-notice.html" },
        { source: "/en/approach", destination: "/en/approach.html" },
        { source: "/en/serangan-project", destination: "/en/serangan-project.html" },
        { source: "/en/canggu-oasis", destination: "/en/canggu-oasis.html" },
        { source: "/en/pererenan-villas", destination: "/en/pererenan-villas.html" },
        { source: "/en/uluwatu-ocean-view", destination: "/en/uluwatu-ocean-view.html" },
        { source: "/en/resources", destination: "/en/resources.html" },
        { source: "/en/seseh-home", destination: "/en/seseh-home.html" },
        { source: "/en/seseh-income", destination: "/en/seseh-income.html" },
        { source: "/en/seseh", destination: "/en/seseh.html" },
        { source: "/en/testimonials", destination: "/en/testimonials.html" },
      ],
      afterFiles: [
        // Pages des pubs Meta : slug anglais conservé.
        { source: "/en/home-seseh-bali", destination: "/maison-seseh-bali" },
        { source: "/en/villa-seseh-bali", destination: "/villa-seseh-bali" },
      ],
      fallback: [],
    };
  },
};

const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN;

const configWithSentry = sentryAuthToken
  ? withSentryConfig(nextConfig, {
      org: "omenstudio",
      project: "sora",
      authToken: sentryAuthToken,
      silent: true,
      widenClientFileUpload: true,
    })
  : nextConfig;

export default withNextIntl(configWithSentry);
