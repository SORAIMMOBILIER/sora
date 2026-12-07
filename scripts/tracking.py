#!/usr/bin/env python3
"""Ajoute le suivi d'audience (Google Tag Manager + Meta Pixel) dans toutes les pages HTML statiques FR et EN.

Les pages du nouveau site (public/*.html et public/en/*.html) ne passent pas par le layout Next.js,
donc elles n'avaient ni GTM ni pixel. Ce script pose un bloc encadré par
<!-- sora-tracking --> ... <!-- /sora-tracking --> juste avant </head>, remplacé à chaque passage.
À relancer après chaque régénération des pages :
    python3 scripts/tracking.py

Règles (mêmes que src/components/layout/google-tag-manager.tsx et cookie-banner.tsx) :
- chargé seulement sur le domaine de production, jamais sur les aperçus Vercel ni en local ;
- pas de bannière de consentement pour l'instant (décision de Steven du 05/12/2026, comme l'ancien site) ;
- chaque envoi de formulaire réussi (dossier, fiche villa, contact) envoie l'événement Meta « Lead »
  et l'événement « generate_lead » dans le dataLayer de GTM (pour GA4 et la conversion Google Ads).
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "public"
START, END = "<!-- sora-tracking -->", "<!-- /sora-tracking -->"

SNIPPET = START + """<script>
(function(){
var H=["www.sora-immobilier.com","sora-immobilier.com"];
if(H.indexOf(location.hostname)<0)return;
window.dataLayer=window.dataLayer||[];
(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','GTM-5MZPP8B5');
!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','949873927292995');fbq('track','PageView');
var of=window.fetch;if(!of)return;
window.fetch=function(u,o){var p=of.apply(this,arguments);try{var url=String(u&&u.url||u),m=(o&&o.method||'GET').toUpperCase();
if(m==='POST'&&(url.indexOf('/api/site-lead')>-1||(window.SORA_DOC_ENDPOINT&&url.indexOf(window.SORA_DOC_ENDPOINT)>-1))){
var t='';try{t=JSON.parse(o.body).form_type||''}catch(e){}
p.then(function(r){if(r&&r.ok){fbq('track','Lead',{content_name:t||'site',content_category:location.pathname});window.dataLayer.push({event:'generate_lead',form_type:t||'site',page_path:location.pathname});}}).catch(function(){});}}catch(e){}return p};
})();
</script>""" + END

def main():
    n = 0
    for f in sorted(ROOT.rglob("*.html")):
        s = f.read_text(encoding="utf-8")
        s2 = re.sub(re.escape(START) + r".*?" + re.escape(END), "", s, flags=re.S)
        if "</head>" not in s2:
            continue
        s2 = s2.replace("</head>", SNIPPET + "\n</head>", 1)
        if s2 != s:
            f.write_text(s2, encoding="utf-8")
            n += 1
    print(n, "pages")

if __name__ == "__main__":
    main()
