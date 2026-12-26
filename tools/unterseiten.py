#!/usr/bin/env python3
"""Gemeinsamer Auftritt aller Unterseiten (25.12.2026): Kopf, Fuss und Schriften der Startseite, je Vorlage ein eigener Seitenkopf.

Aufruf:  python3 tools/unterseiten.py <Ordner mit dem gh-pages-Stand>
Laeuft ueber jede HTML-Datei, die noch das alte site.css laedt, und stellt sie auf assets/seiten.css um. Bei bereits umgestellten Seiten
werden nur Kopf, Fuss und Versionsstempel aus der Startseite nachgezogen. Ein zweiter Lauf aendert nichts.
Unangetastet: Titel, Beschreibung, Canonical, Robots, JSON-LD, Linkziele, Formulare, alle BWW-FEED-Bereiche des Terminlaufs
(tools/gen_event_jsonld.py). Startseite, Weiterleitungen und agb-fassung/ bleiben, wie sie sind.
"""
import glob, hashlib, html as H, json, os, re, sys

RECHT = re.compile(r"^(agb|datenschutz|impressum|widerruf|barrierefreiheit|404\.html)")
KLAPPEN_AUS = re.compile(r"agb|datenschutz|impressum|widerruf|barriere")
WERKZEUG = {"dguv-rechner", "arbeitsschutz-check", "assistent", "notruf-simulator", "unfall-dokumentation", "gefahrstoff-rechner",
            "notfallspiel", "zertifikat-pruefen", "anfrage-status", "zertifikat-duplikat", "dozent-werden", "kalender", "shop", "danke"}
MENUE = [("/inhouse-kurse/", r"^inhouse-kurse/"), ("/fuer-ausbilder/", r"^(fuer-ausbilder|ausbilder-werden|kurse/lehr)"), ("/kurse/", r"^(kurse|kalender|fuer-|brandschutz)"),
         ("/arbeitsschutz-check/", r"^(arbeitsschutz-check|dguv-rechner|assistent|notruf-simulator|unfall-dokumentation|gefahrstoff-rechner|notfallspiel|zertifikat-pruefen|anfrage-status)/"),
         ("/wissen/", r"^(wissen|lernbereich)/"), ("/shop/", r"^shop/")]
# Ausbildungsweg: ein Gang der Kornaehre steht fuer vier Unterrichtseinheiten (wie auf der Startseite)
WEG = {"fuer-ausbilder/": [("Themenbereich I", 6), ("Themenbereich II", 8), ("Fortbildung", 4)], "ausbilder-werden/erste-hilfe-lehrkraft/": [("Themenbereich I", 6), ("Themenbereich II", 8)],
       "kurse/lehrkraefte-ausbildung-lk1/": [("Themenbereich I", 6)], "kurse/lehrkraefte-ausbildung-lk2/": [("Themenbereich II", 8)], "kurse/lehrkraefte-fortbildung/": [("Fortbildung", 4)]}
# Was site.js beim Laden in leere Bereiche schreibt, steht schon im HTML, damit nichts springt. Aendert sich der Startzustand in site.js, hier nachziehen.
START = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "startzustand.json"), encoding="utf-8"))
# Zwei Karten der Wissensuebersicht zeigten dieselbe Zeichnung wie eine andere Karte
TAUSCH = {"wissen/": {"/wissen/erste-hilfe-material-kostenlos/": ("teacher-training", "bww-01-lehrkraft-ausbildung-800"), "/wissen/ersthelfer-und-brandschutzhelfer/": ("fire-safety", "course-eh-fortbildung-v2")}}
LEER = set("area base br col embed hr img input link meta source track wbr".split())
STAEMME = ("Arbeitsschutz Arbeitszeit Arbeitsstätten Arbeits Arbeitgeber Absturz Alleinarbeit| Ausbildungs Auftrags Augen Baustellen Berufs Bescheinigungs Beschäftigungs Betreuungs Betriebssanitäts "
           "Betriebssicherheits Betriebs Bevölkerungs Bewusst Bildschirm Bildungs Brandschutz Chemikalien Datenschutz Dokumentations Drogen Durchgangsarzt Durchsetzungs Eignungs Eingliederungs Einsatz "
           "Erfahrungs Ermächtigungs Ertrinkungs Evakuierungs Explosionsschutz Fortbildungs Flurförder Führerschein Führungs Gefahrgut Gefahrstoff Gefährdungs Gehirn Gemeinschafts Geschäfts Gesundheits Giftinformations "
           "Gleichwertigkeits Grund Haftungs Haushalts Hautschutz Hilfs Hygiene Infektionsschutz Informations Intensiv Jugendarbeits Katastrophen Knochen Kommunikations Kontakt Kosten Krankentransport Kündigungs Ladungs "
           "Lebensmittel Lehrbeauftragten Lehrgangs Lehrkräfte Leiharbeit Leistungs Lohnfort Maßnahmen Melde Mindestteilnehmer Mindest Multiplikatoren Mutterschutz Nachweis Nadelstich Nichtraucher Notarzteinsatz Notfall "
           "Patienten Personen Pflege Pflichten Qualifikations Qualitäts Rauchgas Rechts Rettungshub Rettungsleit Rettungs Sanitäts Schicht Schluss Schulsanitäts Schulungs Schutz Schweige Selbst Sicherheitsdaten Sicherheits "
           "Sofort Sonnen Sport Stornierungs Straßen Struktur Teilnahme Teilnehmer Telefon Tätigkeits Umsatzsteuer Unfallversicherungs Unfall Unternehmens Unterrichts Untersuchungs Verbraucher Verbraucherschlichtung| Vertrau "
           "Wieder Widerrufs Wirbelsäulen Wissens Wunsch Überwachungs Übungs Amputations Anerkennungs Approbations Aufrechnungs Atem Begleit Behandlungs Kopf Durch Medizin Beratungs BERATUNGS BILDUNGS SCHLUSS DATEN BETROFFENEN "
           "arbeits datenschutz einwilligungs feuer lebens brand bedarfs wiederver Lehrberechti Sonders Heiligen Gelsen Mönchen Braun Ludwigs Bescheini Verant Quali quali Orga Orien Veran Vorausse Kenn").replace("|", "").split()
STAMM = re.compile(r"\b(" + "|".join(sorted(STAEMME, key=len, reverse=True)) + r")(?=[a-zäöüßA-Z]{5,})")
KENN = re.compile(r"[A-Za-zÄÖÜäöüß]{13,}")


def ende(t, i):
    """Ende des Elements, dessen Anfangsmarke bei i steht."""
    m = re.compile(r"<([a-zA-Z][\w-]*)\b[^>]*>").match(t, i)
    tag = m.group(1).lower()
    if tag in LEER or m.group(0).endswith("/>"):
        return m.end()
    n, j = 1, m.end()
    for x in re.compile(rf"<(/?){tag}\b[^>]*>", re.I).finditer(t, j):
        n += -1 if x.group(1) else 1
        if not n:
            return x.end()
    raise ValueError(f"<{tag}> ohne Ende bei {i}")


def kinder(t):
    """Direkte Kinder: Elemente, Kommentare und Textstuecke in ihrer Reihenfolge."""
    aus, i = [], 0
    while i < len(t):
        if t.startswith("<!--", i):
            e = t.index("-->", i) + 3
        elif t[i] == "<":
            e = ende(t, i)
        else:
            e = t.find("<", i); e = len(t) if e < 0 else e
        aus.append(t[i:e]); i = e
    return [x for x in aus if x.strip()]


def kopf(x):
    return x[:x.index(">") + 1] if x.startswith("<") else ""


def klassen(x):
    m = re.search(r'\bclass="([^"]*)"', kopf(x)); return set(m.group(1).split()) if m else set()


def innen(x):
    return x[x.index(">") + 1:x.rindex("</")]


def worte(x):
    return len(re.sub(r"<[^>]+>", " ", x).replace("&nbsp;", " ").split())


# ---------------------------------------------------------------- Text: Trennstellen und feste Verbindungen
def texte(t, f):
    """Wendet f auf sichtbaren Text an; Skripte, Formularfelder, Zeichnungen und die Bereiche des Terminlaufs bleiben."""
    fest = re.compile(r"<!--.*?-->|<(script|style|svg|textarea|select|noscript|form)\b.*?</\1>|<[^>]+>", re.S)
    lauf = re.compile(r"<!-- ?BWW-FEED-(\w+):START.*?BWW-FEED-\1:END ?-->", re.S)
    aus, i = [], 0
    for r in lauf.finditer(t):
        aus.append(_texte(t[i:r.start()], f, fest)); aus.append(r.group(0)); i = r.end()
    return "".join(aus) + _texte(t[i:], f, fest)


def _texte(t, f, fest):
    aus, i = [], 0
    for m in fest.finditer(t):
        aus.append(f(t[i:m.start()])); aus.append(m.group(0)); i = m.end()
    return "".join(aus) + f(t[i:])


def norm(t):
    nb = "\\1&nbsp;"
    t = re.sub(r"(§§?) (?=\d)", nb, t)
    t = re.sub(r"\b(DIN(?: EN)?(?: ISO)?|(?:EN )?ISO|ASR|Vorschrift|Regel|Information|Grundsatz(?:es)?|Abschnitt|Anlage|Absatz|Abs\.|Art\.|Nr\.|Kennziffer|Themenbereich) (?=A?[\dIV])", nb, t)
    t = re.sub(r"(?<![\d.])(\d[\d.,]*) (?=(?:%|€|UE|Euro|Prozent|Unterrichtseinheiten|Minuten|Stunden|Tage?n?|Jahren?|Monaten?|Wochen|Personen|Teilnehmende|Ersthelfer|km|cm|mm|m²|m|kg|ml|l|°C)(?![\w-]))", nb, t)
    return re.sub(r"(?:(?<=&nbsp;)|(?<![\w&;/-]))(\d{3}-\d{3}|\d{4,5}-\d)(?![\w-])", '<span class="fest">\\1</span>', t)


def trennen(t):
    t = re.sub(r"&shy;|\u00ad", "", t)
    def wort(m):
        w = STAMM.sub(lambda s: s.group(1) + "&shy;", m.group(0), count=1)
        a, _, b = w.partition("&shy;")
        if len(b) >= 13:
            b = STAMM.sub(lambda s: s.group(1) + "&shy;", b, count=1) if STAMM.match(b) else re.sub(
                r"(versicherungs|genossen|dokumentations|sicherheits|schutz|management|meldungs|beurteilungs|einrichtungs|berechtigungs|beauftragten?|haltungs|arbeits|leistungs|vergütungs|kennzeich|bestim|ver(?=ordnung)|versicherungs(?=träger))(?=[a-zäöü]{4,})", "\\1&shy;", b, count=1)
        return a + ("&shy;" + b if b else "")
    return KENN.sub(wort, t).replace("Unfallversicherungs&shy;", "Unfall&shy;versicherungs&shy;")


def ueberschriften(t):
    return re.sub(r"(<h[1-4]\b[^>]*>)(.*?)(</h[1-4]>)", lambda m: m[1] + re.sub(r"Erste-Hilfe|Leinefelde-Worbis|§§? ?\d+[a-z]?", lambda x: f'<span class="fest">{x[0]}</span>', _texte(m[2], trennen, re.compile(r"<[^>]+>"))) + m[3], t, flags=re.S)


# ---------------------------------------------------------------- Bausteine
def spalten(m):
    """Mobil stehen Tabellenzeilen untereinander; der Spaltenname steht dann davor (data-spalte, nur per CSS sichtbar)."""
    t = m.group(0)
    if "</thead>" not in t:
        return t
    kopfz, rumpf = t.split("</thead>", 1)
    namen = [H.escape(H.unescape(re.sub(r"&shy;", "", re.sub(r"<[^>]+>", "", x))).strip(), quote=True) for x in re.findall(r"<th\b[^>]*>(.*?)</th>", kopfz, re.S)]

    def zeile(z):
        nr = iter(range(99))

        def zelle(c):
            i = next(nr)
            return c.group(0) if not i or i >= len(namen) or "data-spalte" in c.group(0) else f'<{c.group(1)} data-spalte="{namen[i]}"{c.group(2)}>'
        return re.sub(r"<(t[dh])\b([^>]*)>", zelle, z.group(0))
    return kopfz + "</thead>" + re.sub(r"<tr\b.*?</tr>", zeile, rumpf, flags=re.S)


def einklappen(main):
    """Lange Absatzfolgen stehen schon im HTML unter „Mehr Infos", damit beim Laden nichts springt. Sichtbar bleibt der erste Inhalt unter der
    Ueberschrift und die Liste oder Tabelle nach einem Satz mit Doppelpunkt (T-1946); kein Abschnitt verschwindet ganz."""
    ruhe = [(m.start(), ende(main, m.start())) for m in re.finditer(r"<(?:details|form|nav|aside)\b", main)]
    aus, i = [], 0
    for h in re.finditer(r"</h2>", main):
        if h.start() < i or any(a < h.start() < b for a, b in ruhe):
            continue
        j, teile = h.end(), []
        while True:
            j2 = re.compile(r"(?:\s|<!--(?:(?!BWW|-->).)*-->)*", re.S).match(main, j).end()
            m = re.compile(r"<(p|ul|ol|h3|h4|table|blockquote)\b[^>]*>").match(main, j2)
            if not m:
                break
            e = ende(main, j2); st = main[j2:e]
            if re.search(r"<(?:input|button|select|textarea|img)\b", st) or re.search(r'class="(?:[^"]* )?(?:btn|article-related|article-sources|topic-links|termine-|form-hint|related|quelle)', m.group(0)):
                break
            teile.append((m.group(1), j2, e, worte(st))); j = e
        start = sicht = 0
        while start < len(teile) and (sicht < 15 or teile[start - 1][0][0] == "h"):
            if teile[start][0][0] != "h":
                sicht += teile[start][3]
            start += 1
        while 0 < start < len(teile) and teile[start][0] in ("ul", "ol", "table") and re.sub(r"<[^>]+>", "", main[teile[start - 1][1]:teile[start - 1][2]]).rstrip().endswith(":"):
            start += 1
        rest = teile[start:]
        if sum(t[3] for t in rest) < 60:
            continue
        a, b = rest[0][1], rest[-1][2]
        aus.append(main[i:a] + '<details class="mehr"><summary>Mehr Infos</summary>' + main[a:b] + "</details>"); i = b
    return "".join(aus) + main[i:]


R = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")


def kreuz(n, x0=0.0, p=63.0, h=60, w=26):
    """n Gaenge der Kornaehre wie auf der Startseite: zwei flache Bahnen mit Webkanten, die steigende liegt vorn."""
    a, m, c = (h - w - 2) / 2, h / 2, .36 * p
    unten, oben = [], []
    for i in range(n):
        x = x0 + i * p
        for s, ton in ((-1, "#25704e" if i % 2 else "#8bbf73"), (1, "#8bbf73" if i % 2 else "#25704e")):
            d = lambda v: f"M{R(x - v)} {R(m + s * a)}H{R(x)}C{R(x + c)} {R(m + s * a)} {R(x + p - c)} {R(m - s * a)} {R(x + p)} {R(m - s * a)}" + ("h1.2" if i < n - 1 else "")
            v = 1 if i else 0
            o = f'<path class="w" d="M{R(x + p / 2 - 14)} {R(m + s * 7.5)}L{R(x + p / 2 + 14)} {R(m - s * 7.5)}" stroke-width="{w + 6}"/>' if s > 0 else ""
            if ton == "#8bbf73":
                o += f'<path d="{d(0)}" stroke="#25704e" stroke-width="{w + 2}"/>'
            o += f'<path d="{d(v)}" stroke="{ton}" stroke-width="{w}"/><path d="{d(v)}" stroke="rgb(255 255 255/.6)" stroke-width="{R(w * .8)}"/><path d="{d(2 * v)}" stroke="{ton}" stroke-width="{R(w * .8 - 2.6)}"/>'
            (oben if s > 0 else unten).append(o)
    return "".join(unten) + "".join(oben)


def weg(teile):
    li = "".join(f'<li style="--n:{n}"><svg viewBox="0 0 {n * 63} 60" width="{n * 63}" height="60" aria-hidden="true"><g fill="none">{kreuz(n)}</g></svg><p><b>{name}</b> {n * 4}&nbsp;Unterrichtseinheiten</p></li>' for name, n in teile)
    return f'<div class="aehre"><ol class="gang">{li}</ol><p class="kl">Ein Gang im Band steht für vier Unterrichtseinheiten.</p></div>'


def groesse(h1):
    n = len(H.unescape(re.sub(r"<[^>]+>|&shy;", "", h1)))
    return "kurz" if n <= 26 else "mittel" if n <= 56 else "lang" if n <= 66 else "riesig"


def vorlage(rel, main):
    if RECHT.match(rel):
        return "recht"
    if re.match(r"standorte/[^/]+/", rel):
        return "ort"
    if "course-hero" in main:
        return "kurs"
    if rel.split("/")[0] in WERKZEUG:
        return "werkzeug"
    if "article-stand" in main or re.match(r"(wissen|ausbilder-werden|lernbereich)/[^/]+/", rel):
        return "artikel"
    return "uebersicht"


def frei(img, site):
    """Zeichnung ohne weissen Rand und ohne weisse Flaechen zwischen den Figuren, sofern vorhanden (media/illustrations/bww/frei/)."""
    def eins(m):
        n = re.sub(r"-(?:400|800)$", "", m.group(1)) + ("-film" if "data-film" in img else "")      # Film und Standbild: gleicher Ausschnitt
        return f'src="/media/illustrations/bww/frei/{n}.webp"' if os.path.exists(os.path.join(site, "media/illustrations/bww/frei", n + ".webp")) else m.group(0)
    neu = re.sub(r'src="/media/illustrations/bww/([\w-]+)\.webp"', eins, img)
    if neu != img:
        neu = re.sub(r' (?:srcset|sizes)="[^"]*"', "", neu)
        try:
            from PIL import Image
            w, h = Image.open(site + re.search(r'src="([^"]+)"', neu).group(1)).size
            neu = re.sub(r' width="\d+"', f' width="{w}"', neu); neu = re.sub(r' height="\d+"', f' height="{h}"', neu)
            if " width=" not in neu:
                neu = neu.replace("<img", f'<img width="{w}" height="{h}"', 1)
        except ImportError:
            pass
    return neu


def luft(bild, site):
    """Filmfassungen haben unten einen leeren Rand: sein Anteil an der Bildhoehe, damit die Figuren auf der Binde stehen."""
    m = re.search(r'<img[^>]*data-film[^>]*>', "".join(bild)); m = m and re.search(r'src="([^"]+)"', m.group(0))
    if not m:
        return ""
    from PIL import Image
    a = Image.open(site + m.group(1)).convert("RGBA").getchannel("A")
    return f' style="--luft:{1 - a.point(lambda v: 255 * (v > 40)).getbbox()[3] / a.height:.3f}"'


NEBEN = {"article-stand", "form-hint", "hero-note", "small-note", "img-hint", "preis-hinweis"}


def seitenkopf(main, rel, art, site):
    m = re.search(r'<section class="page-hero[^"]*"[^>]*>', main)
    if not m:
        return main
    a, e = m.start(), ende(main, m.start())
    vor, nach, rumpf = main[:a], main[e:], main[m.end():e - len("</section>")]
    krumen = re.search(r'<nav class="(?:breadcrumbs|crumb)"[^>]*>.*?</nav>', vor + rumpf, re.S)
    if krumen:
        krumen = krumen.group(0); vor, rumpf = vor.replace(krumen, ""), rumpf.replace(krumen, "")
        krumen = krumen.replace('class="crumb"', 'class="breadcrumbs"')
        if "aria-label" not in kopf(krumen):
            krumen = krumen.replace("<nav", '<nav aria-label="Brotkrümel"', 1)
    teile = []
    for x in kinder(rumpf):
        teile += kinder(innen(x)) if kopf(x) in ("<div>", '<div class="page-inner">') else [x]
    dach = h1 = tat = lose = ""; satz, neben, bild = [], [], []
    for x in teile:
        k = klassen(x)
        if x.startswith("<h1"):
            h1 = innen(x)
        elif "eyebrow" in k:
            dach = innen(x)
        elif "hero-actions" in k:
            tat += x
        elif "btn" in k:
            lose += x
        elif k & NEBEN:
            neben.append(x)
        elif x.startswith(("<img", "<figure", "<div class=\"illustration", "<div class=\"eco-hero-card")):
            bild.append(x)
        elif x.startswith("<p") and sum(map(worte, satz)) + worte(x) > 62 and satz:
            neben.insert(0, x.replace("<p", '<p class="satz"', 1))
        else:
            satz.append(x)
    tat += f'<div class="hero-actions">{lose}</div>' if lose else ""
    if art == "ort" and not bild:
        bild = ['<img class="bww-ill" src="/media/illustrations/bww/locations-map.webp" width="442" height="427" alt="">']
    if art == "artikel" and dach:
        neben.insert(0, f'<p class="eyebrow">{dach}</p>'); dach = ""
    bild = [frei(b, site) for b in bild]
    bild = [re.sub(r'\s(?:loading|fetchpriority|decoding)="[^"]*"', "", b).replace("<img", '<img fetchpriority="high"', 1) for b in bild]
    band = "" if rel in WEG or art == "recht" and bild else '<i class="binde" aria-hidden="true"></i>'
    if "eco-hero-card" in "".join(bild):
        band = ""
    figur = f'<div class="figur"{luft(bild, site)}>{band}{"".join(bild)}</div>' if bild or band else ""
    kopfteil = (f'<section class="page-hero{"" if bild else " ohne"}"><div class="kt"><h1 class="{groesse(h1)}">{h1}</h1>' + (f'<p class="eyebrow">{dach}</p>' if dach else "") + "".join(satz) + tat + f"</div>{figur}</section>")
    return vor.rstrip() + (krumen or "") + kopfteil + (weg(WEG[rel]) if rel in WEG else "") + (f'<div class="beleg">{"".join(neben)}</div>' if neben else "") + nach


STIL_WEG = re.compile(r' style="(?=[^"]*(?:max-width|margin|padding|font-size|font-weight|gradient|min-height|text-align))[^"]*"')


def inhalt(main, site):
    formen = {}

    def merken(m):      # Formulare und Skripte unveraendert durchreichen
        k = f"\0{len(formen)}\0"; formen[k] = m.group(0); return k
    main = re.sub(r"<(script|style)\b.*?</\1>|<form\b.*?</form>", merken, main, flags=re.S)
    main = re.sub(r'(<div class="article-note">(?:(?!</div>|<h2).)*?</p>)(?=(?:(?!</div>).)*<h2)', r'\1</div>', main, flags=re.S)      # sieben Artikel: Kasten war nie geschlossen
    main = STIL_WEG.sub("", main)
    main = re.sub(r"<img\b[^>]*>", lambda m: frei(m.group(0), site), main)
    main = re.sub(r"<table\b.*?</table>", spalten, main, flags=re.S)
    main = main.replace('termin-cta">Buchen →<', 'termin-cta">Platz buchen<').replace('termin-cta">Warteliste →<', 'termin-cta">Warteliste<')
    main = re.sub(r' ↗(?=</a>)| →(?=</a>)', "", main)
    main = re.sub(r"\0\d+\0", lambda m: formen[m.group(0)], main)
    main = re.sub(r"<form\b[^>]*>", lambda m: STIL_WEG.sub("", m.group(0)) if "eh-rechner" in m.group(0) else m.group(0), main)
    # Abschnitte mit Formular: Ueberschrift links, Formular rechts
    aus, i = [], 0
    for m in re.finditer(r'<section class="((?:section|section-soft)[^"]*)"', main):
        if m.start() < i:
            continue
        e = ende(main, m.start())
        try:
            k = kinder(innen(main[m.start():e]))
        except ValueError:      # Abschnitt mit fehlendem </div> (mein-bereich/): Browser schliesst selbst
            continue
        if any("section-head" in klassen(x) for x in k) and any(x.startswith("<form") or "form-wrap" in klassen(x) for x in k):
            aus.append(main[i:m.start()] + f'<section class="{m.group(1)} mit-formular"' + main[m.end():e]); i = e
    return "".join(aus) + main[i:]


def rahmen(start):
    """Kopf, Hinweiszeile und Fuss, wie die Startseite sie zeigt."""
    k = re.search(r'<a class="sprung".*?</header>', start, re.S).group(0)
    f = re.search(r'<p class="mass hinweis">.*?</footer>', start, re.S).group(0)
    return k, f


WIDERRUF = '<a href="https://software-wippermann.de/widerruf?org=%s#vertrag-widerrufen">Vertrag widerrufen%s</a>'


def fuss(f, rel):
    """Shopseiten: Verkaeufer ist Personal Paramedic e.K., deshalb stehen dort beide Widerrufslinks mit ihrer Unterscheidung."""
    if not re.match(r"(shop|danke)/", rel):
        return f
    alt = WIDERRUF % ("bww", "")
    if alt not in f:
        raise ValueError("Widerrufslink im Fuss der Startseite nicht gefunden")
    return f.replace(alt, WIDERRUF % ("bww", " – Kurse der BWW") + WIDERRUF % ("personal-paramedic", " – Shop (Personal Paramedic)"))


def stempel(site, name):
    return f"/assets/{name}?v=" + hashlib.sha1(open(os.path.join(site, "assets", name), "rb").read()).hexdigest()[:8]


def aktiv(k, rel):
    for ziel, muster in MENUE:
        if re.match(muster, rel):
            return k.replace(f'<a href="{ziel}"', f'<a aria-current="page" href="{ziel}"' if rel == ziel[1:] else f'<a class="hier" href="{ziel}"', 1)
    return k


def umbau(t, rel, start, site):
    k, f = rahmen(start); k = aktiv(k, rel); f = fuss(f, rel)
    if "/assets/seiten.css" in t:      # schon umgestellt: Rahmen nachziehen
        t = re.sub(r'<a class="sprung".*?</header>', lambda m: k, t, count=1, flags=re.S)
        t = re.sub(r'<p class="mass hinweis">.*?</footer>', lambda m: f, t, count=1, flags=re.S)
        return marken(t, site)
    a = t.find("<main"); b = t.index(">", a) + 1; e = t.rindex("</main>")
    main = re.sub(r"</?head>|</?body>", "", t[b:e])
    main = re.sub(r"<h3>([^<]*)</h2>", r"<h2>\1</h2>", main.replace("&amp;amp;", "&amp;"))      # zwei Schreibfehler im Bestand (404, fuer-kitas)
    main = re.sub(r'^\s*<section class="section compact"[^>]*><div class="section-head"[^>]*>(.*?)</div>(<div class="hero-actions"[^>]*>.*?</div>)', r'<section class="page-hero">\1\2</section><section class="section">', main, count=1, flags=re.S)      # 404
    for ziel, (alt, bild) in TAUSCH.get(rel, {}).items():
        main, n = re.subn(rf'(<a class="knowledge-card"[^>]*href="{ziel}"[^>]*><img[^>]*src="/media/illustrations/bww/){alt}\.webp', lambda m: m[1] + bild + ".webp", main)
        if n != 1:
            raise ValueError(f"Bildtausch {ziel}: {n}")
    art = vorlage(rel, main)
    main = inhalt(seitenkopf(main, rel, art, site), site)
    if not KLAPPEN_AUS.search(rel):
        main = einklappen(main)
    main = ueberschriften(texte(main, norm))
    kopfteil, rest = t[:a], t[e + len("</main>"):]
    zwischen = kopfteil[kopfteil.index("</header>") + len("</header>"):] if "</header>" in kopfteil else ""
    kopfteil = re.sub(r"<body[^>]*>.*", "", kopfteil, flags=re.S)
    kopfteil = re.sub(r"\s*</head>\s*$", "", kopfteil)
    kopfteil = re.sub(r'\s*<link rel="stylesheet" href="/assets/(?:site|fx|bewertungen|kalender)\.css[^>]*>', "", kopfteil)
    kopfteil += ('<link rel="preload" href="/assets/fonts/national-park.woff2" as="font" type="font/woff2" crossorigin>'
                 "<script>document.documentElement.className=matchMedia('(prefers-reduced-motion:reduce)').matches?'js':'js wickelt'</script>"
                 f'<link rel="stylesheet" href="/assets/seiten.css">')
    leiste = re.search(r'<aside class="sticky-book".*?</aside>', rest, re.S)
    leiste = leiste.group(0) if leiste and art in ("artikel", "ort", "kurs", "uebersicht") else ""
    schluss = re.sub(r"<footer\b.*?</footer>|<aside class=\"sticky-book\".*?</aside>", "", rest, flags=re.S)
    schluss = re.sub(r'\s*<script[^>]*src="/assets/(?:fx|smooth)\.js[^>]*></script>', "", schluss)
    schluss = schluss.replace("</body>", '<script src="/assets/kopf.js" defer></script></body>', 1)
    haupt = '<main id="hauptinhalt" tabindex="-1">'
    for i, x in START.get(rel, {}).items():
        main, n = re.subn(rf'(id="{i}"[^>]*>)\s*(?=</)', lambda m: m[1] + x, main, count=1)
        if not n:
            raise ValueError(f"#{i} fehlt")
    return marken(kopfteil + f'</head><body class="v-{art}">' + k + zwischen.strip() + haupt + main + "</main>" + f + leiste + schluss.lstrip(), site)


def marken(t, site):
    return re.sub(r'(?<=["\'])/assets/((?:seiten|kopf|site|booking|film|bewertungen|kalender)\.(?:css|js))(?:\?v=[\w]+)?(?=["\'])',
                  lambda m: stempel(site, m.group(1)) if os.path.exists(os.path.join(site, "assets", m.group(1))) else m.group(0), t)


def main():
    site = os.path.abspath(sys.argv[1]) + "/"
    start = open(site + "index.html", encoding="utf-8").read()
    neu = marken(start, site); n = 0
    if neu != start:
        open(site + "index.html", "w", encoding="utf-8").write(neu); n += 1
    for f in sorted(glob.glob(site + "**/*.html", recursive=True)):
        rel = os.path.relpath(f, site).replace(os.sep, "/"); rel = re.sub(r"index\.html$", "", rel)
        t = open(f, encoding="utf-8").read()
        if not rel or not re.search(r"/assets/(?:site|seiten)\.css", t) or "<main" not in t:
            continue
        try:
            u = umbau(t, rel, neu, site)
        except Exception as x:
            raise SystemExit(f"FEHLER unterseiten.py: {rel}: {x!r}")
        if u != t:
            open(f, "w", encoding="utf-8").write(u); n += 1
    print(f"unterseiten.py: {n} Dateien geaendert")


if __name__ == "__main__":
    main()
