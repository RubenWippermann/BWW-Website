#!/usr/bin/env python3
"""Zwei Wissensartikel 22.12.2026 aus der Vorlage wissen/brandschutzhelfer-anzahl bauen.

Idempotent: Seiten werden neu geschrieben, Sitemap/llms.txt/Wissensübersicht nur ergänzt,
wenn der Eintrag fehlt. Aufruf aus dem Repo-Stamm: python3 scripts/wissen_artikel_22_12.py
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://www.multiplikatorenstelle.de"
VORLAGE = ROOT / "wissen/brandschutzhelfer-anzahl/index.html"
DATUM, DATUM_DE = "2026-12-22", "22.12.2026"

ARTIKEL = [
    {
        "slug": "ersthelfer-und-brandschutzhelfer",
        "titel": "Ersthelfer und Brandschutzhelfer: geht beides?",
        "h1": "Ersthelfer und Brandschutzhelfer: Darf eine Person beides sein?",
        "kat": "Brandschutz",
        "desc": "Ersthelfer nach DGUV Vorschrift 1, Brandschutzhelfer nach ASR A2.2: was beide Rollen verlangen und wann eine Person beides übernehmen kann.",
        "karte": "Zwei Rollen, zwei Quoten: Was Ersthelfer und Brandschutzhelfer unterscheidet und wann eine Person beides übernehmen kann.",
        "bild": "fire-safety", "w": 316, "h": 433,
        "quellen_kurz": "DGUV Vorschrift 1, ASR A2.2, DGUV Information 205-023",
        "kurs_href": "/kurse/brandschutzhelfer/", "kurs_text": "Brandschutzhelfer-Kurs ansehen",
        "intro": "Viele Betriebe suchen Beschäftigte, die im Notfall Erste Hilfe leisten und bei einem Entstehungsbrand richtig handeln. Beide Aufgaben stehen in unterschiedlichen Regeln, haben eigene Quoten und eigene Schulungen. Dieser Artikel ordnet beides für Unternehmer, Fachkräfte für Arbeitssicherheit und Ausbilder.",
        "lead": "Ja. Keine der einschlägigen Regeln verbietet, dass eine Person Ersthelfer und Brandschutzhelfer zugleich ist. Die Person braucht aber <strong>beide Schulungen</strong>, und der Betrieb muss <strong>beide Quoten</strong> getrennt erfüllen. Ob die Doppelrolle sinnvoll ist, klärt die <strong>Gefährdungsbeurteilung</strong>.",
        "fakten": [
            "<strong>Ersthelfer:</strong> DGUV Vorschrift 1 § 26, bei 2 bis 20 Anwesenden mindestens 1, darüber 5 % (Verwaltung, Handel) oder 10 % (sonstige Betriebe)",
            "<strong>Brandschutzhelfer:</strong> ASR A2.2, Richtwert 5 % der Beschäftigten bei normaler Brandgefährdung",
            "Schulung Ersthelfer: 9 Unterrichtseinheiten, Fortbildung in der Regel alle 2 Jahre",
            "Schulung Brandschutzhelfer: Theorie und praktische Löschübung, Auffrischung empfohlen alle 3 bis 5 Jahre (DGUV Information 205-023)",
        ],
        "abschnitte": [
            ("Zwei Rollen, zwei Rechtsgrundlagen",
             "<p><strong>Ersthelfer</strong> leisten bis zum Eintreffen des Rettungsdienstes Erste Hilfe. Die Zahl regelt die <strong>DGUV Vorschrift 1 „Grundsätze der Prävention“ (§ 26)</strong>: Bei 2 bis 20 anwesenden Versicherten muss mindestens eine Person ausgebildet sein, bei mehr als 20 Anwesenden 5 % in Verwaltungs- und Handelsbetrieben und 10 % in sonstigen Betrieben.</p>"
             "<p><strong>Brandschutzhelfer</strong> alarmieren, unterstützen die Räumung und bekämpfen Entstehungsbrände mit Feuerlöscheinrichtungen. Grundlage ist die <strong>Technische Regel für Arbeitsstätten ASR A2.2 „Maßnahmen gegen Brände“</strong>. Bei normaler Brandgefährdung gilt ein Anteil von 5 % der Beschäftigten als Richtwert; bei erhöhter Brandgefährdung kann die Gefährdungsbeurteilung mehr verlangen.</p>"),
            ("Kann eine Person beide Aufgaben übernehmen?",
             "<p>Ja, das ist in vielen Betrieben üblich. Die Person zählt dann für <strong>beide Quoten</strong>. Drei Punkte solltest du dabei klären:</p>"
             "<ul><li><strong>Gleichzeitigkeit:</strong> Bei einem Brand mit Verletzten kann dieselbe Person nicht zugleich löschen, räumen und versorgen. Plane deshalb so, dass im Ernstfall mehrere geschulte Personen da sind.</li>"
             "<li><strong>Anwesenheit:</strong> Beide Quoten müssen zu jeder Arbeitszeit erfüllt sein, also auch in Schichten, Urlaub und Krankheit.</li>"
             "<li><strong>Belastung:</strong> Wer beide Rollen trägt, braucht Zeit für zwei Schulungen und ihre Auffrischung. Das gehört in die Arbeitszeit.</li></ul>"),
            ("Schulungen, Fristen und Kosten",
             "<p>Die <strong>Erste-Hilfe-Ausbildung</strong> umfasst 9 Unterrichtseinheiten. Damit Ersthelfer als ausgebildet gelten, ist in der Regel alle 2 Jahre eine Fortbildung mit ebenfalls 9 Unterrichtseinheiten nötig. Für betriebliche Ersthelfer übernimmt der Unfallversicherungsträger die Lehrgangsgebühren, wenn eine ermächtigte Stelle ausbildet.</p>"
             "<p>Die <strong>Brandschutzhelfer-Ausbildung</strong> besteht aus Theorie (Brandschutz im Betrieb, Verhalten im Brandfall, Alarmierung) und einer praktischen Löschübung. Die DGUV Information 205-023 empfiehlt eine Auffrischung alle 3 bis 5 Jahre. Die Kosten trägt in der Regel der Arbeitgeber.</p>"
             "<p>Beide Kurse lassen sich als Inhouse-Schulung an aufeinanderfolgenden Terminen planen. So fehlt das Team nicht an zwei weit auseinanderliegenden Tagen.</p>"),
            ("So planst du die Besetzung",
             "<ol><li>Anwesende je Schicht und Standort zählen.</li>"
             "<li>Ersthelfer-Zahl nach DGUV Vorschrift 1 berechnen, zum Beispiel mit dem <a href=\"/dguv-rechner/\">DGUV-Rechner</a>.</li>"
             "<li>Brandschutzhelfer-Zahl nach ASR A2.2 und Gefährdungsbeurteilung festlegen.</li>"
             "<li>Prüfen, wer beide Rollen übernehmen kann, und für jede Schicht eine Vertretung benennen.</li>"
             "<li>Namen im Aushang und in der Brandschutzordnung nennen, Fristen für die Auffrischung eintragen.</li></ol>"),
        ],
        "hinweis": "<strong>Abgrenzung:</strong> Brandschutzhelfer sind nicht dasselbe wie Evakuierungshelfer oder Brandschutzbeauftragte. Betriebssanitäter sind keine Ersthelfer mit Zusatznamen, sondern haben eine eigene, längere Ausbildung.",
        "faq": [
            ("Zählt eine Person mit beiden Ausbildungen für beide Quoten?",
             "Ja. Wer als Ersthelfer und als Brandschutzhelfer ausgebildet ist, zählt für die Ersthelfer-Quote nach DGUV Vorschrift 1 und für den Brandschutzhelfer-Anteil nach ASR A2.2. Im Ernstfall kann die Person aber nur eine Aufgabe zur gleichen Zeit erfüllen."),
            ("Ersetzt der Brandschutzhelfer-Kurs die Erste-Hilfe-Ausbildung?",
             "Nein. Der Brandschutzhelfer-Kurs behandelt Brandschutz und Löschübung, keine Erste-Hilfe-Maßnahmen. Für Ersthelfer ist die Ausbildung mit 9 Unterrichtseinheiten bei einer ermächtigten Stelle nötig."),
            ("Wer bezahlt die beiden Kurse?",
             "Die Lehrgangsgebühren für betriebliche Ersthelfer übernimmt in der Regel der Unfallversicherungsträger, wenn eine ermächtigte Stelle ausbildet. Die Brandschutzhelfer-Ausbildung bezahlt in der Regel der Arbeitgeber."),
            ("Wie oft müssen beide Rollen aufgefrischt werden?",
             "Ersthelfer brauchen in der Regel alle 2 Jahre eine Fortbildung mit 9 Unterrichtseinheiten. Für Brandschutzhelfer empfiehlt die DGUV Information 205-023 eine Auffrischung alle 3 bis 5 Jahre."),
            ("Kann man beide Kurse an einem Tag machen?",
             "Die Erste-Hilfe-Ausbildung füllt mit 9 Unterrichtseinheiten bereits einen Tag. Praktikabel ist es, beide Kurse an aufeinanderfolgenden Tagen oder als Inhouse-Schulung im eigenen Betrieb zu planen."),
        ],
        "verwandt": [
            ("/kurse/brandschutzhelfer/", "Brandschutzhelfer-Kurs"),
            ("/kurse/erste-hilfe-ausbildung/", "Erste-Hilfe-Ausbildung"),
            ("/wissen/ersthelfer-anzahl-dguv/", "Anzahl Ersthelfer"),
            ("/wissen/brandschutzhelfer-anzahl/", "Anzahl Brandschutzhelfer"),
            ("/wissen/evakuierungshelfer/", "Evakuierungshelfer"),
        ],
        "quellen": "DGUV Vorschrift 1 „Grundsätze der Prävention“, § 26 · DGUV Grundsatz 304-001 · ASR A2.2 „Maßnahmen gegen Brände“ (BAuA) · DGUV Information 205-023 „Brandschutzhelfer“. Kein Ersatz für Rechtsberatung; maßgeblich ist die geltende Fassung sowie deine Gefährdungsbeurteilung.",
        "llms": "Ersthelfer und Brandschutzhelfer: Darf eine Person beides sein?",
    },
    {
        "slug": "erste-hilfe-material-kostenlos",
        "titel": "Erste-Hilfe-Material kostenlos: offizielle Quellen",
        "h1": "Erste-Hilfe-Material kostenlos: offizielle Quellen für Ausbilder und Lehrkräfte",
        "kat": "Lehrkräfte",
        "desc": "Kostenlose Anleitungen, Aushänge und Handbücher zur Ersten Hilfe: welche DGUV-Schriften es gibt, wofür sie taugen und was Ausbilder beim Einsatz beachten.",
        "karte": "Anleitung, Aushang, Handbuch: Welche kostenlosen DGUV-Schriften sich für Unterricht und Betrieb eignen.",
        "bild": "teacher-training", "w": 461, "h": 428,
        "quellen_kurz": "DGUV Information 204-006, 204-001, 204-007, 204-022, 202-059, DGUV Grundsatz 304-001",
        "kurs_href": "/fuer-ausbilder/", "kurs_text": "Lehrkraft werden",
        "intro": "Wer Erste Hilfe unterrichtet oder im Betrieb organisiert, sucht oft Anleitungen zum Ausdrucken, Aushänge und Arbeitsblätter. Die gesetzliche Unfallversicherung stellt dafür Schriften bereit, die du als PDF herunterladen kannst. Hier steht, welche es gibt und wofür sie sich eignen.",
        "lead": "Die wichtigsten kostenlosen Unterlagen kommen von der <strong>DGUV</strong>: die <strong>Anleitung zur Ersten Hilfe</strong> (DGUV Information 204-006), der <strong>Aushang Erste Hilfe</strong> (204-001) und das <strong>Handbuch zur Ersten Hilfe</strong> (204-007). Du findest sie als PDF in der DGUV-Publikationsdatenbank; gedruckte Exemplare gibt es oft über den eigenen Unfallversicherungsträger.",
        "fakten": [
            "<strong>Anleitung zur Ersten Hilfe</strong> (DGUV Information 204-006): kompaktes Heft, für Teilnehmende und den Verbandkasten",
            "<strong>Aushang Erste Hilfe</strong> (DGUV Information 204-001): Plakat mit Notruf, Ersthelfern und Ablauf",
            "<strong>Handbuch zur Ersten Hilfe</strong> (DGUV Information 204-007): Nachschlagewerk für den Betrieb",
            "Für Ausbilder verbindlich: <strong>DGUV Grundsatz 304-001</strong> mit Inhalten und Rahmen der Lehrgänge",
        ],
        "abschnitte": [
            ("Was es kostenlos gibt",
             "<p>In der Publikationsdatenbank der DGUV stehen die Schriften zur Ersten Hilfe zum Download bereit. Für Unterricht und Betrieb sind vor allem diese hilfreich:</p>"
             "<ul><li><strong>DGUV Information 204-006 „Anleitung zur Ersten Hilfe“:</strong> Maßnahmen in kurzer Form, geeignet als Handreichung im Kurs.</li>"
             "<li><strong>DGUV Information 204-001 „Erste Hilfe“ (Aushang):</strong> zum Ausfüllen mit Ersthelfern, Notrufnummer und Standort des Verbandkastens.</li>"
             "<li><strong>DGUV Information 204-007 „Handbuch zur Ersten Hilfe“:</strong> ausführlicher, zum Nachschlagen im Betrieb.</li>"
             "<li><strong>DGUV Information 204-022 „Erste Hilfe im Betrieb“:</strong> Organisation der Ersten Hilfe für Unternehmer und Führungskräfte.</li>"
             "<li><strong>DGUV Information 202-059 „Erste Hilfe in Schulen“:</strong> für Schulleitungen und Lehrkräfte an allgemeinbildenden Schulen.</li></ul>"),
            ("Wofür sich das Material eignet und wofür nicht",
             "<p>Die Schriften erklären Maßnahmen, ersetzen aber keine Übung. Herz-Lungen-Wiederbelebung, Seitenlage oder Druckverband lernen Teilnehmende nur, wenn sie es selbst am Übungsphantom und am Partner machen. Arbeitsblätter und Aushänge sind deshalb Ergänzung, kein Ersatz für einen Lehrgang.</p>"
             "<p>Achte beim Einsatz auf den <strong>Stand der Schrift</strong>. Fachliche Empfehlungen ändern sich mit den Leitlinien des European Resuscitation Council (ERC) und des German Resuscitation Council (GRC). Lade Material deshalb direkt bei der DGUV und nicht aus Kopien unbekannter Herkunft.</p>"),
            ("Hinweise für Ausbilder und Lehrkräfte",
             "<ul><li><strong>Inhalte nach DGUV Grundsatz 304-001:</strong> Lehrgänge für betriebliche Ersthelfer folgen diesem Grundsatz. Eigenes Material muss zu den dort genannten Inhalten passen.</li>"
             "<li><strong>Kinderreanimation:</strong> Die DGUV-Lehrunterlagen für Laien arbeiten auch beim Kind mit dem Verhältnis <strong>30:2</strong> (Herzdruckmassage zu Beatmung). Medizinisch empfehlen ERC und GRC für Kinder <strong>15:2</strong>, vor allem für geschultes Personal. Nenne im Unterricht beide Werte und erkläre den Unterschied.</li>"
             "<li><strong>Rechte an Bildern:</strong> Fotos, Grafiken und Folien Dritter brauchen eine Erlaubnis. Die DGUV-Schriften nennen ihre Nutzungsbedingungen im Impressum.</li>"
             "<li><strong>Barrierearm:</strong> Große Schrift, kurze Sätze und Piktogramme helfen Teilnehmenden mit wenig Deutschkenntnissen.</li></ul>"),
        ],
        "hinweis": "<strong>Für Betriebe:</strong> Der ausgefüllte Aushang gehört gut sichtbar an zentrale Stellen, zum Beispiel neben den Verbandkasten. Die Namen der Ersthelfer müssen aktuell sein.",
        "faq": [
            ("Wo bekomme ich eine Erste-Hilfe-Anleitung zum Ausdrucken?",
             "Die DGUV Information 204-006 „Anleitung zur Ersten Hilfe“ steht als PDF in der Publikationsdatenbank der DGUV. Gedruckte Hefte gibt es häufig über den eigenen Unfallversicherungsträger."),
            ("Ist der Aushang Erste Hilfe Pflicht?",
             "Die DGUV Vorschrift 1 verlangt, dass Hinweise zur Ersten Hilfe und Notrufnummern im Betrieb bekannt gemacht werden. Der Aushang DGUV Information 204-001 ist dafür ein gängiges Mittel."),
            ("Darf ich DGUV-Material im eigenen Kurs verwenden?",
             "Die Schriften sind für Information und Unterricht gedacht. Die genauen Nutzungsbedingungen stehen im Impressum der jeweiligen Schrift; bei Bildern und Grafiken Dritter brauchst du eine Erlaubnis."),
            ("Welches Verhältnis gilt bei der Wiederbelebung von Kindern?",
             "In der Laienausbildung nach DGUV gilt auch beim Kind 30:2. Medizinisch empfehlen ERC und GRC für Kinder 15:2, vor allem für geschultes Personal. Beide Werte sollten im Unterricht genannt werden."),
            ("Ersetzt kostenloses Material den Erste-Hilfe-Kurs?",
             "Nein. Betriebliche Ersthelfer brauchen eine Ausbildung mit 9 Unterrichtseinheiten bei einer ermächtigten Stelle. Material hilft beim Wiederholen, die Handgriffe übst du nur im Kurs."),
        ],
        "verwandt": [
            ("/fuer-ausbilder/", "Lehrkräfte und Lehrbeauftragte"),
            ("/kurse/lehrkraefte-fortbildung/", "Lehrkräfte-Fortbildung"),
            ("/wissen/erste-hilfe-aushang/", "Erste-Hilfe-Aushang"),
            ("/wissen/reanimation-kind-saeugling/", "Reanimation bei Kind und Säugling"),
            ("/wissen/lehrkraefte-erste-hilfe/", "Erste Hilfe für Lehrkräfte"),
        ],
        "quellen": "DGUV Information 204-006 „Anleitung zur Ersten Hilfe“ · DGUV Information 204-001 „Erste Hilfe“ (Aushang) · DGUV Information 204-007 „Handbuch zur Ersten Hilfe“ · DGUV Information 204-022 „Erste Hilfe im Betrieb“ · DGUV Information 202-059 „Erste Hilfe in Schulen“ · DGUV Grundsatz 304-001 · ERC/GRC-Leitlinien Reanimation. Medizinische Begriffe abgeglichen mit DocCheck Flexikon.",
        "llms": "Erste-Hilfe-Material kostenlos: offizielle Quellen für Ausbilder und Lehrkräfte",
    },
]


def e(s):
    return html.escape(s, quote=True)


def ld(obj):
    return '<script type="application/ld+json">' + json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "</script>"


def kopf(a, url):
    bild = f"{BASE}/media/illustrations/bww/{a['bild']}.webp"
    og = a["titel"] + " | BWW Wissensdatenbank"
    metas = (
        f'<title>{e(a["titel"])}</title><meta name="description" content="{e(a["desc"])}">'
        f'<link rel="canonical" href="{url}"><meta name="robots" content="index,follow,max-image-preview:large">'
        f'<meta property="og:locale" content="de_DE"><meta property="og:title" content="{e(og)}">'
        f'<meta property="og:description" content="{e(a["desc"])}"><meta property="og:type" content="article">'
        f'<meta property="article:published_time" content="{DATUM}"><meta property="article:modified_time" content="{DATUM}">'
        f'<meta property="og:url" content="{url}"><meta property="og:image" content="{bild}">'
        f'<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{e(og)}">'
        f'<meta name="twitter:description" content="{e(a["desc"])}"><meta name="twitter:image" content="{bild}">'
    )
    org = {"@type": "Organization", "name": "BWW UG (haftungsbeschränkt)", "url": BASE + "/"}
    schemata = [
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Start", "item": BASE + "/"},
            {"@type": "ListItem", "position": 2, "name": "Wissen", "item": BASE + "/wissen/"},
            {"@type": "ListItem", "position": 3, "name": a["h1"]}]},
        {"@context": "https://schema.org", "@type": "Article", "headline": a["h1"], "description": a["desc"],
         "image": bild, "inLanguage": "de-DE", "datePublished": DATUM, "dateModified": DATUM, "author": org,
         "publisher": dict(org, logo={"@type": "ImageObject", "url": BASE + "/media/bww-logo-transparent.png"}),
         "mainEntityOfPage": url},
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": f, "acceptedAnswer": {"@type": "Answer", "text": t}} for f, t in a["faq"]]},
    ]
    return metas, "".join(ld(s) for s in schemata)


def hauptteil(a):
    teile = [
        '<main id="hauptinhalt" tabindex="-1"><nav class="breadcrumbs" aria-label="Brotkrümel"><a href="/">Start</a>'
        '<span class="sep" aria-hidden="true">›</span><a href="/wissen/">Wissen</a><span class="sep" aria-hidden="true">›</span>'
        f'<span class="current">{e(a["h1"])}</span></nav>',
        f'<section class="page-hero"><div><span class="eyebrow">Wissensdatenbank · {e(a["kat"])}</span><h1>{e(a["h1"])}</h1>',
        f'<p class="article-stand">Stand: {DATUM_DE} · Redaktion BWW · Quellen: {e(a["quellen_kurz"])}</p>',
        '<p class="form-hint" style="font-size:.8125rem;line-height:1.4;color:var(--ink)"><strong>Allgemeine Informationen.</strong> '
        f'Diese Seite ersetzt keine ärztliche oder rechtliche Beratung. Im Notfall: Notruf 112. Stand: {DATUM_DE}. Diese Seite wurde mit Unterstützung von KI erstellt. '
        'Fehler melden: <a href="mailto:info@multiplikatorenstelle.de">info@multiplikatorenstelle.de</a>. Verantwortlich: siehe <a href="/impressum/">Impressum</a>.</p>',
        f'<p>{e(a["intro"])}</p><div class="hero-actions"><a class="btn primary" href="{a["kurs_href"]}">{e(a["kurs_text"])}</a>'
        '<a class="btn ghost" href="/wissen/">Zur Wissensdatenbank</a></div></div>',
        f'<img class="bww-ill" src="/media/illustrations/bww/{a["bild"]}.webp" width="{a["w"]}" height="{a["h"]}" alt="{e(a["h1"])}" fetchpriority="high"></section>',
        f'<section class="section article-body"><p class="answer-lead"><strong>Direkt beantwortet:</strong> {a["lead"]}</p>',
        '<div class="key-facts"><h2>Kurz gefasst</h2><ul>' + "".join(f"<li>{f}</li>" for f in a["fakten"]) + "</ul></div>",
    ]
    teile += [f"<h2>{e(t)}</h2>{inhalt}" for t, inhalt in a["abschnitte"]]
    teile.append(f'<div class="article-note">{a["hinweis"]}</div><h2>Häufige Fragen</h2>')
    teile += [f"<h3>{f}</h3><p>{t}</p>" for f, t in a["faq"]]
    teile.append('<p class="article-related">' + "".join(f'<a href="{h}">{e(t)}</a>' for h, t in a["verwandt"]) + "</p>")
    teile.append(f'<p class="article-sources"><strong>Offizielle Quellen:</strong> {a["quellen"]}</p>')
    return "".join(teile)


def seite(vorlage, a):
    url = f"{BASE}/wissen/{a['slug']}/"
    metas, schemata = kopf(a, url)
    h = re.sub(r"<title>.*?(?=<link rel=\"icon\")", lambda _: metas, vorlage, count=1, flags=re.S)
    h = re.sub(r'<script type="application/ld\+json">\{"@context":"https://schema.org","@type":"BreadcrumbList".*?</head>',
               lambda _: schemata + "</head>", h, count=1, flags=re.S)
    h = re.sub(r'<main id="hauptinhalt" tabindex="-1">.*?(?=<aside class="kurs-kasten")',
               lambda _: hauptteil(a), h, count=1, flags=re.S)
    return h


def main():
    vorlage = VORLAGE.read_text(encoding="utf-8")
    sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    llms = (ROOT / "llms.txt").read_text(encoding="utf-8")
    index = (ROOT / "wissen/index.html").read_text(encoding="utf-8")
    for a in ARTIKEL:
        url = f"{BASE}/wissen/{a['slug']}/"
        ziel = ROOT / "wissen" / a["slug"] / "index.html"
        ziel.parent.mkdir(parents=True, exist_ok=True)
        ziel.write_text(seite(vorlage, a), encoding="utf-8")
        if f"<loc>{url}</loc>" not in sitemap:
            sitemap = sitemap.replace("</urlset>", f"<url><loc>{url}</loc><lastmod>{DATUM}</lastmod>"
                                      "<changefreq>monthly</changefreq><priority>0.6</priority></url></urlset>", 1)
        if f"({url})" not in llms:
            llms = llms.replace("\n## Preise", f"\n- [{a['llms']}]({url})\n## Preise", 1)
        if f'href="/wissen/{a["slug"]}/"' not in index:
            karte = (f'<a class="knowledge-card" data-cat="{e(a["kat"])}" href="/wissen/{a["slug"]}/">'
                     f'<img class="bww-ill" src="/media/illustrations/bww/{a["bild"]}.webp" width="{a["w"]}" height="{a["h"]}" '
                     f'alt="{e(a["h1"])}" loading="lazy" decoding="async"><span>{e(a["kat"])}</span>'
                     f'<h3>{e(a["h1"])}</h3><p>{e(a["karte"])}</p></a>')
            anker = '<a class="knowledge-card knowledge-card--text" data-cat="Brandschutz" href="/wissen/evakuierungshelfer/">'
            assert anker in index
            index = index.replace(anker, karte + anker, 1)
    (ROOT / "sitemap.xml").write_text(sitemap, encoding="utf-8")
    (ROOT / "llms.txt").write_text(llms, encoding="utf-8")
    (ROOT / "wissen/index.html").write_text(index, encoding="utf-8")


if __name__ == "__main__":
    main()
