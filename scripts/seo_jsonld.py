#!/usr/bin/env python3
"""Ajoute les données structurées (JSON-LD) dans les pages FR et EN du site.

À relancer après chaque régénération des pages anglaises :
    python3 scripts/seo_jsonld.py
Le bloc est encadré par <!-- seo-jsonld --> ... <!-- /seo-jsonld --> et remplacé à chaque passage.
Chiffres : Référentiel SORA (prix 2026, USD = € x 1,122 arrondi au millier).
"""
import html, json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "public"
SITE = "https://www.sora-immobilier.com"
ORG_ID = SITE + "/#organisation"

SLUG_EN = {"index": "", "blog": "blog", "calculateur": "calculator", "confidentialite": "privacy", "contact": "contact",
    "conventions-fiscales-indonesie": "indonesia-tax-treaties", "equipe": "team", "espace-client": "client-area", "faq": "faq",
    "garanties": "guarantees", "mentions-legales": "legal-notice", "methode": "approach", "projet-serangan": "serangan-project",
    "realisation-canggu": "canggu-oasis", "realisation-pererenan": "pererenan-villas", "realisation-uluwatu": "uluwatu-ocean-view",
    "ressources": "resources", "seseh-maison": "seseh-home", "seseh-revenus": "seseh-income", "seseh": "seseh", "temoignages": "testimonials"}

def org(lang):
    fr = lang == "fr"
    return {
        "@type": ["RealEstateAgent", "Organization"],
        "@id": ORG_ID,
        "name": "SORA Immobilier",
        "alternateName": ["SORA", "SORA Real Estate"],
        "url": SITE + "/",
        "logo": SITE + "/favicon.ico",
        "image": SITE + "/og-image.jpg",
        "email": "contact@sora-immobilier.com",
        "telephone": "+33756282553",
        "description": ("Promoteur-ingénieur à Bali : SORA conçoit, construit, gère et revend des villas avec piscine privée, "
                        "clés en main, pour des investisseurs internationaux. 28 villas livrées et en gestion.") if fr else
                       ("Engineer-led property developer in Bali: SORA designs, builds, manages and resells turnkey private-pool villas "
                        "for international investors. 28 villas delivered and under management."),
        "address": {"@type": "PostalAddress", "streetAddress": "Jl. Raya Tumbak Bayuh, Pererenan", "addressLocality": "Mengwi",
                    "addressRegion": "Bali", "postalCode": "80351", "addressCountry": "ID"},
        "areaServed": ["Bali", "Lombok", "FR", "BE", "CH", "LU", "CA"],
        "knowsLanguage": ["fr", "en"],
        "founder": [
            {"@type": "Person", "name": "Gabriel Lapierre", "jobTitle": "Directeur général" if fr else "CEO",
             "sameAs": ["https://www.linkedin.com/in/gabriel-lapierre/", "https://www.instagram.com/gabriel_lapierre_/",
                        "https://www.youtube.com/@GABRIEL_LAPIERRE"]},
            {"@type": "Person", "name": "Nitham Lapierre", "jobTitle": "Directrice du développement" if fr else "Head of development"}],
        "sameAs": ["https://www.instagram.com/sora.realestate/"],
    }

def website(lang):
    return {"@type": "WebSite", "@id": SITE + "/#site", "url": SITE + "/", "name": "SORA Immobilier",
            "inLanguage": ["fr", "en"], "publisher": {"@id": ORG_ID}}

VILLAS = [("Élégance", "Elegance", 149000, 167000, 1, 55), ("Prestige", "Prestige", 239000, 268000, 2, 87),
          ("Signature", "Signature", 299000, 335000, 2, 87), ("Exception", "Exception", 469000, 526000, 3, 211),
          ("Green River", "Green River", 899000, 1009000, 4, 300)]

def seseh(lang, url):
    fr = lang == "fr"
    cur = "EUR" if fr else "USD"
    offers = []
    for nfr, nen, eur, usd, ch, m2 in VILLAS:
        offers.append({"@type": "Offer", "name": ("Villa " + nfr) if fr else (nen + " villa"),
                       "price": eur if fr else usd, "priceCurrency": cur, "availability": "https://schema.org/PreOrder",
                       "url": url, "seller": {"@id": ORG_ID},
                       "description": (f"{ch} chambre{'s' if ch > 1 else ''}, {m2} m² habitables, piscine privée, prix 2026 tout compris")
                       if fr else (f"{ch} bedroom{'s' if ch > 1 else ''}, {m2} m² living space, private pool, 2026 all-inclusive price")})
    return {"@type": "Product", "@id": url + "#seseh-sunset-villas", "name": "Seseh Sunset Villas",
            "brand": {"@id": ORG_ID}, "category": "Villa" if fr else "Villa",
            "description": ("20 villas avec piscine privée à 300 m de la plage de Seseh, à 8 minutes de Canggu, Bali. "
                            "Bail notarié de 30 + 30 ans, livraison au T3 2028, garantie de revenus de 7 % net par an pendant 36 mois.")
                           if fr else ("20 private-pool villas 300 m from Seseh beach, 8 minutes from Canggu, Bali. "
                            "Notarised 30 + 30 year leasehold, delivery Q3 2028, 7% net yearly income guarantee for 36 months."),
            "image": SITE + "/og-image.jpg",
            "offers": {"@type": "AggregateOffer", "priceCurrency": cur, "lowPrice": 149000 if fr else 167000,
                       "highPrice": 899000 if fr else 1009000, "offerCount": len(offers), "offers": offers}}

def serangan(lang, url):
    fr = lang == "fr"
    return {"@type": "Product", "@id": url + "#serangan-palm-villas", "name": "Serangan Palm Villas", "brand": {"@id": ORG_ID},
            "description": ("Six villas sur mesure sur la côte sud de Lombok, à 50 m de la mer, près de Selong Belanak. "
                            "6 à 8 suites, 400 à 600 m² habitables, livraison en 18 mois.") if fr else
                           ("Six bespoke villas on Lombok's south coast, 50 m from the sea near Selong Belanak. "
                            "6 to 8 suites, 400 to 600 m² of living space, delivery in 18 months."),
            "offers": {"@type": "AggregateOffer", "priceCurrency": "EUR" if fr else "USD", "lowPrice": 1050000 if fr else 1178000,
                       "offerCount": 6, "availability": "https://schema.org/PreOrder", "seller": {"@id": ORG_ID}}}

def faq(page):
    qs = re.findall(r"<details><summary>(.*?)</summary>(.*?)</details>", page, re.S)
    clean = lambda x: html.unescape(re.sub(r"<[^>]+>", " ", x)).replace("\xa0", " ").strip()
    clean2 = lambda x: re.sub(r"\s+", " ", clean(x))
    return {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": clean2(q),
            "acceptedAnswer": {"@type": "Answer", "text": clean2(a)}} for q, a in qs]} if qs else None

def page_meta(page):
    t = re.search(r"<title>(.*?)</title>", page, re.S)
    d = re.search(r'<meta name="description" content="([^"]*)"', page)
    return (html.unescape(t.group(1)).strip() if t else ""), (html.unescape(d.group(1)) if d else "")

def build(slug, lang, page):
    url = SITE + ("/" if slug == "index" else "/" + slug) if lang == "fr" else SITE + "/en" + ("" if slug == "index" else "/" + SLUG_EN[slug])
    title, desc = page_meta(page)
    graph = [org(lang), website(lang), {"@type": "WebPage", "@id": url + "#page", "url": url, "name": title, "description": desc,
             "inLanguage": lang, "isPartOf": {"@id": SITE + "/#site"}, "about": {"@id": ORG_ID}}]
    if slug in ("seseh", "seseh-maison", "seseh-revenus"):
        graph.append(seseh(lang, url))
    if slug == "projet-serangan":
        graph.append(serangan(lang, url))
    if slug == "faq":
        f = faq(page)
        if f: graph.append(f)
    if slug == "conventions-fiscales-indonesie":
        graph.append({"@type": "Article", "headline": title, "description": desc, "inLanguage": lang, "url": url,
                      "author": {"@id": ORG_ID}, "publisher": {"@id": ORG_ID}, "datePublished": "2026-12-04"})
    return {"@context": "https://schema.org", "@graph": graph}

def inject(path, slug, lang):
    page = path.read_text()
    page = re.sub(r"\n?<!-- seo-jsonld -->.*?<!-- /seo-jsonld -->", "", page, flags=re.S)
    data = json.dumps(build(slug, lang, page), ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    block = f'\n<!-- seo-jsonld --><script type="application/ld+json">{data}</script><!-- /seo-jsonld -->'
    page = page.replace("</head>", block + "\n</head>", 1)
    path.write_text(page)

n = 0
for slug, en in SLUG_EN.items():
    fr = ROOT / f"{slug}.html"
    if fr.exists(): inject(fr, slug, "fr"); n += 1
    enp = ROOT / "en" / f"{en or 'index'}.html"
    if enp.exists(): inject(enp, slug, "en"); n += 1
print(n, "pages")
