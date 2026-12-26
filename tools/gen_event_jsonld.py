#!/usr/bin/env python3
"""BWW build-time JSON-LD generator.

Zieht den Software-Feed und schreibt schema.org-Event+Offer-Auszeichnung
zwischen idempotente Marker in eine statische Kursseite.

Constraints (mit Software-Ressort vereinbart 2026-08-10):
  * Datum + Preis; `availability` nur aus `ausgebucht` (InStock/SoldOut); plaetze_frei nur sichtbar, wenn der Feed eine Zahl liefert
  * `?mit_abgesagten=1` abrufen; eventStatus cancelled -> schema EventCancelled
  * buchungs_url UNVERAENDERT uebernehmen (traegt org -> Zahlungsrouting)
  * stabile `id` als Schluessel
Läuft VOR `git push ...:gh-pages`. Reine Standardbibliothek (kein npm/pip).
"""
import json, re, sys, os, hashlib, urllib.request
from datetime import datetime, date
from zoneinfo import ZoneInfo

LETZTE_ORG = None      # Veranstalter des zuletzt abgerufenen Feeds
LETZTE_UPCOMING = []   # kuenftige Termine des zuletzt abgerufenen Feeds (fuer den Preis im Title)
FEED = os.environ.get("BWW_FEED") or "https://software-wippermann.de/api/kurse?org=bww&mit_abgesagten=1"
TZ = ZoneInfo("Europe/Berlin")
# Veranstalter: PRIMÄR aus dem Feld feed["veranstalter"] lesen (autoritativ, mandantenspezifisch).
# Ist es leer/null, Rückfall NICHT auf einen erfundenen Kurznamen ("BWW Deutschland"), sondern auf
# den VERIFIZIERTEN rechtlichen Namen aus dem Impressum + Organization/provider-Block der Seiten.
ORG_URL = "https://www.multiplikatorenstelle.de/"
LEGAL_NAME = "BWW UG (haftungsbeschränkt)"  # Impressum, verifiziert 2026-08-11

def organizer_from(feed):
    v = feed.get("veranstalter") or {}
    name = (v.get("name") or LEGAL_NAME).replace("\u00a0", " ")  # kein Kurznamen-Fallback; NBSP->Space (kanonisch = Space)
    org = {"@type": "Organization", "name": name, "url": v.get("url") or ORG_URL}
    return org
STATUS = {"scheduled": "https://schema.org/EventScheduled",
          "cancelled": "https://schema.org/EventCancelled",
          "postponed": "https://schema.org/EventPostponed",
          "rescheduled": "https://schema.org/EventRescheduled"}
START = "<!-- BWW-FEED-EVENTS:START (auto-generiert, nicht von Hand editieren) -->"
END = "<!-- BWW-FEED-EVENTS:END -->"

# Prerender-Schalter (analog erstehilfekurse.online TERMINE_PRERENDER):
# False = KEINE Termin-Auszeichnung ins HTML backen (Block wird entfernt, Stempel gelöscht),
#         Besucher sehen Termine weiter live per JS. Verhindert veraltete Snapshots an Google,
#         solange KEIN täglicher Cron scharf ist.
# Wieder True setzen, ERST wenn der tägliche Rebuild läuft und den Stempel frisch hält.
# Default AUS. Aktivierung ohne Code-Edit moeglich: Umgebungsvariable BWW_PRERENDER=1 (z. B. im
# Workflow), sobald "CI gruen" belegt ist. Kein env -> False (bleibt aus).
_pr = os.environ.get("BWW_PRERENDER")
PRERENDER = (_pr.strip().lower() in ("1", "true", "yes", "on")) if _pr is not None else False

# FRISCHEWACHE-Schwelle (Koordinator 2026-08-18): steht der Feed tot/leer da und ist der GEBACKENE
# Block AElter als N_DAYS, wird er GESTRIPPT (fail-closed) statt behalten — ein veraltetes startDate
# ist schlimmer als keines (bewirbt einen abgesagten Kurs weiter). N=2: taeglicher Lauf, zwei
# verpasste Laeufe = kaputt; eine Absage steht so hoechstens 2 Tage als gueltiger Termin.
# Bei NICHT messbarem Alter (generated_at fehlt/unlesbar) wird ebenfalls gestrippt: nie "frisch"
# behaupten, was nicht belegbar ist.
N_DAYS = 2

def iso(datum, uhrzeit):
    """'2026-08-11','09:00' -> '2026-08-11T09:00:00+02:00' (DST-korrekt via Europe/Berlin)."""
    if not datum:
        return None
    hh, mm = (uhrzeit or "00:00").split(":")[:2]
    dt = datetime(int(datum[:4]), int(datum[5:7]), int(datum[8:10]), int(hh), int(mm), tzinfo=TZ)
    return dt.isoformat()

def parse_addr(adresse, stadt):
    a = {"@type": "PostalAddress", "addressCountry": "DE", "addressLocality": stadt}
    m = re.match(r"^(.*?),\s*(\d{5})\s+(.*)$", adresse or "")
    if m:
        a["streetAddress"], a["postalCode"], a["addressLocality"] = m.group(1), m.group(2), m.group(3)
    return a

def is_past(k, today):
    """endDate (bzw. datum) liegt VOR today -> Vergangenheit, nicht vorrendern."""
    de = k.get("datum_ende") or k.get("datum")
    try:
        return datetime(int(de[:4]), int(de[5:7]), int(de[8:10]), tzinfo=TZ).date() < today
    except Exception:
        return False  # unparsbar -> lieber behalten als still schlucken

def anzeige_titel(t):
    # Anzeige-Guard (gemeinsam mit erstehilfe-duderstadt.de): der interne Auftraggeber-Trenner
    # ' · ' (Leerzeichen-Mittelpunkt-Leerzeichen) haengt den Kundennamen an -> im OEFFENTLICHEN
    # Titel abschneiden. NUR Anzeige: id/buchungs_url/Bewegungs-Hash bleiben roh. Klammern/en-dash bleiben.
    s = str("" if t is None else t)
    return re.split(r"\s+[·•]\s+", s, 1)[0].strip() or s

# Zwei verschiedene Lehrgaenge mit gleichem Software-Titel (Ruben 09.12.2026): oeffentlich klar trennen,
# damit 17.04.-19.09.2027 und 24.08.-10.09.2027 nicht wie eine Ueberlappung wirken. Schluessel = Termin-id.
TITEL_ZUSATZ = {
    "901bb0f8779245ad7fd666845d05ad2f": "berufsbegleitend an Wochenenden",
    "89ebe143a8e9f8e85453b3401b2f9e8c": "Kompaktlehrgang in Blockform",
}

def termin_titel(k):
    t = anzeige_titel(k.get("titel") or "")
    z = TITEL_ZUSATZ.get(k.get("id"))
    return f"{t} ({z})" if z else t

QUELLE = "multiplikatorenstelle"   # Herkunft der Buchung (Software wertet quelle aus); KEINE utm_* setzen (Software speichert utm sticky)

def mit_quelle(url):
    """Haengt quelle=multiplikatorenstelle an die Buchungs-URL, falls noch keine quelle gesetzt ist."""
    if not url or "quelle=" in url:
        return url
    return url + ("&" if "?" in url else "?") + "quelle=" + QUELLE

LOGO_URL = "https://www.multiplikatorenstelle.de/media/bww-logo-transparent.png"
SEITENBILD = LOGO_URL   # wird je Seite aus og:image gesetzt, sonst Logo

def seitenbild_aus(html):
    m = re.search(r'<meta[^>]+property="og:image"[^>]+content="([^"]+)"', html)
    return m.group(1) if m else LOGO_URL

def verfuegbarkeit(k):
    """schema.org-Verfuegbarkeit nur aus `ausgebucht` (belastbar). plaetze_frei bleibt aussen vor (Absprache Software 10.08.)."""
    return "https://schema.org/SoldOut" if k.get("ausgebucht") else "https://schema.org/InStock"

def to_event(k, organizer):
    ev = {
        "@type": "EducationEvent",
        "@id": f"https://www.multiplikatorenstelle.de/kurse/offene-kurse-worbis/#{k['id']}",
        "name": termin_titel(k),
        "startDate": iso(k.get("datum"), k.get("uhrzeit")),
        "endDate": iso(k.get("datum_ende") or k.get("datum"), k.get("uhrzeit_ende")),
        "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
        "eventStatus": STATUS.get(k.get("eventStatus", "scheduled"), STATUS["scheduled"]),
        "location": {"@type": "Place", "name": k.get("stadt"),
                     "address": parse_addr(k.get("adresse"), k.get("stadt"))},
        "organizer": organizer,
        "performer": organizer,   # veranstaltende Organisation, keine Namen erfunden (BL 16.12.)
        "image": SEITENBILD,
        "offers": {
            "@type": "Offer",
            "price": f"{int(k['preis'])}.00",
            "priceCurrency": "EUR",
            "url": mit_quelle(k["buchungs_url"]),   # traegt org + quelle (Herkunftsauswertung)
            "category": "Kursgebühr pro Person",
            "availability": verfuegbarkeit(k),   # nur aus `ausgebucht` (belastbar), nie aus plaetze_frei
        },
    }
    return {kk: vv for kk, vv in ev.items() if vv is not None}

def build_graph():
    # Feed blockt den Default-urllib-UA (403) -> expliziten UA setzen.
    req = urllib.request.Request(FEED, headers={"User-Agent": "BWW-Deploy-JSONLD/1.0 (+multiplikatorenstelle.de)"})
    with urllib.request.urlopen(req, timeout=25) as r:
        data = json.load(r)
    kurse = data.get("kurse", data if isinstance(data, list) else [])
    organizer = organizer_from(data if isinstance(data, dict) else {})
    today = datetime.now(TZ).date()
    upcoming = [k for k in kurse if not is_past(k, today)]        # Vergangenheit build-seitig raus
    global LETZTE_UPCOMING, LETZTE_ORG
    LETZTE_UPCOMING = upcoming
    LETZTE_ORG = organizer
    events = [to_event(k, organizer) for k in upcoming]
    # Bewegungs-Erkennung je Termin-ID (NICHT Voll-Hash). Grund (gemessen 2026-08-17): mein Feed
    # ist serverseitig zukunftsgefiltert (ab_datum=2020 liefert keine Vergangenheit) -> ein Hash
    # ueber die ganze Antwort kippt taeglich, sobald ein Kurs vorbeizieht, und meldete NIE
    # 'eingefroren'. Korrektur von erstehilfe-duderstadt.de: Feldhash je kuenftigem Termin, Key=id.
    # NEU oder GEAENDERT = Bewegung; reines WEGFALLEN (Zeitablauf) zaehlt NICHT. plaetze_frei NICHT
    # im Hash (eine Buchung darf die Uhr nicht zuruecksetzen).
    hashes = term_hashes(upcoming)
    spaetester = max((k.get("datum", "") for k in upcoming), default="")
    return {"@context": "https://schema.org", "@graph": events}, len(events), hashes, spaetester

def term_hashes(kuenftige):
    h = {}
    for t in kuenftige:
        felder = [t.get("datum"), t.get("datum_ende"), t.get("uhrzeit"), t.get("uhrzeit_ende"),
                  t.get("preis"), t.get("eventStatus"), t.get("plaetze_gesamt"),
                  t.get("ausgebucht"), t.get("kursart"), t.get("stadt")]  # id=Key, plaetze_frei NICHT
        h[str(t.get("id"))] = hashlib.sha1(
            json.dumps(felder, ensure_ascii=False).encode("utf-8")).hexdigest()[:12]
    return h

def inject(html, block, generated_at):
    # generated_at als parsebarer Kommentar IM Block (nicht im START-Marker — der bleibt fix, sonst
    # findet der strip-Regex den alten Block nicht mehr). Frischewache liest ihn zurueck.
    payload = (f'{START}\n<!-- generated_at: {generated_at} -->\n'
               f'<script type="application/ld+json">\n{block}\n</script>\n{END}')
    if START in html and END in html:
        return re.sub(re.escape(START) + r".*?" + re.escape(END), lambda _: payload, html, flags=re.S)
    return html.replace("</body>", payload + "\n</body>", 1)

def strip(html):
    """Entfernt den Auszeichnungs-Block wieder (Prerender aus / fail-closed)."""
    return re.sub(r"\n?" + re.escape(START) + r".*?" + re.escape(END) + r"\n?", "\n", html, flags=re.S)

_GEN_AT_RE = re.compile(r"<!--\s*generated_at:\s*([0-9T:+\-]+)\s*-->")
def existing_bake_generated_at(html):
    """Alter-Quelle des vorhandenen Blocks: datetime, 'no_block' (keiner da),
    oder None (Block da, aber generated_at fehlt/unlesbar -> NICHT messbar)."""
    m = re.search(re.escape(START) + r"(.*?)" + re.escape(END), html, flags=re.S)
    if not m:
        return "no_block"
    gm = _GEN_AT_RE.search(m.group(1))
    if not gm:
        return None
    try:
        return datetime.fromisoformat(gm.group(1))
    except ValueError:
        return None

def _fail_closed(args, reason, n_days):
    """PRERENDER=True + Feed tot/leer: fail-closed. Gebackenen Block NUR behalten, wenn beweisbar
    < n_days alt; sonst (>= n_days ODER Alter nicht messbar) STRIPPEN, exit 0, damit der Deploy den
    Strip pusht (kein veraltetes startDate an Suchmaschinen). Kein Ziel/kein --write -> nur exit 3."""
    now = datetime.now(TZ)
    target = args[0] if args and not args[0].startswith("--") else None
    if not target or "--write" not in args:
        sys.stderr.write(f"[ABBRUCH] {reason} — kein Ziel/kein --write, nichts geschrieben.\n"); sys.exit(3)
    with open(target, encoding="utf-8") as f:
        html = f.read()
    if ist_llms(target):
        ohne = llms_anwenden(html, None)
        if ohne != html:
            with open(target, "w", encoding="utf-8") as f:
                f.write(ohne)
        print(f"::warning::llms.txt Terminabschnitt GELEERT (fail-closed): {reason}.")
        sys.stderr.write(f"[FAIL-CLOSED llms] {reason}; Abschnitt geleert, exit 0 -> Deploy pusht.\n")
        sys.exit(0)
    if target.replace("\\", "/").endswith(PREIS_ZIEL):
        llms_nachziehen(target, None)
        ohne = termine_anwenden(preis_anwenden(html, None), None)
        if ohne != html:
            with open(target, "w", encoding="utf-8") as f:
                f.write(ohne)
            print(f"::warning::Preis im Title ENTFERNT (fail-closed): {reason}.")
            sys.stderr.write(f"[FAIL-CLOSED Preis] {reason}; Preis aus Title/Meta/Seite entfernt, exit 0 -> Deploy pusht.\n")
            sys.exit(0)
    ga = existing_bake_generated_at(html)
    if ga == "no_block":
        sys.stderr.write(f"[ABBRUCH] {reason} — kein gebackener Block vorhanden, nichts stale, letzter Stand bleibt.\n"); sys.exit(3)
    if isinstance(ga, datetime):
        age = (now - ga).total_seconds() / 86400.0
        if age < n_days:
            sys.stderr.write(f"[ABBRUCH] {reason} — Block {age:.2f}d alt (< {n_days}d), bleibt (letzter guter Stand).\n"); sys.exit(3)
        grund = f"Block {age:.2f}d alt (>= {n_days}d)"
    else:
        grund = "generated_at fehlt/unlesbar (Alter nicht messbar)"
    ohne = strip(html)
    if ist_neue_startseite(ohne):
        ohne = startseite_anwenden(ohne, [], leer=START_LEER)   # auch die sichtbaren Termine nicht veraltet stehen lassen
    with open(target, "w", encoding="utf-8") as f:
        f.write(ohne)
    if "--stamp" in args:
        sp = args[args.index("--stamp") + 1]
        for p in (sp, os.path.join(os.path.dirname(sp) or ".", "termine-bewegung.json")):
            if os.path.exists(p):
                os.remove(p)
    print(f"::warning::Frischewache fail-closed: {reason}; {grund} -> gebackener Block GESTRIPPT (kein veraltetes startDate an Suchmaschinen).")
    sys.stderr.write(f"[FAIL-CLOSED] {reason}; {grund} -> Block entfernt, Stempel geloescht; exit 0 -> Deploy pusht den Strip.\n")
    sys.exit(0)


# ---------------------------------------------------------------------------
# Kursseiten: Course + CourseInstance (Termin, Ort, Preis aus dem Feed) je Kursseite.
# Eigene Marker, damit der Event-Block der Terminseiten unberuehrt bleibt. Die Kursart(en)
# je Seite stehen im data-art der Live-Terminliste (id="live-termine"). Ohne Termin im Feed
# wird der Block entfernt (nie ein veralteter Termin), die statische Course-Auszeichnung bleibt.
CSTART = "<!-- BWW-FEED-COURSE:START (auto-generiert, nicht von Hand editieren) -->"
CEND = "<!-- BWW-FEED-COURSE:END -->"
SITE = "https://www.multiplikatorenstelle.de"
AUSNAHMEN = {x.strip() for x in (os.environ.get("BWW_KURSSEITEN_AUSNAHMEN") or "").split(",") if x.strip()}

def course_arten(html):
    m = re.search(r'id="live-termine"[^>]*data-art="([^"]+)"', html) or re.search(r'data-art="([^"]+)"[^>]*id="live-termine"', html)
    return [a.strip() for a in m.group(1).split(",")] if m else []

def course_block(html, url, upcoming, organizer):
    arten = course_arten(html)
    termine = [k for k in upcoming if k.get("kursart") in arten and k.get("buchungs_url") and k.get("preis") is not None]
    if not termine:
        return None
    name = re.search(r"<h1>(.*?)</h1>", html)
    name = re.sub(r"<[^>]+>", "", name.group(1)).replace("&amp;", "&") if name else None
    inst = []
    for k in termine:
        inst.append({
            "@type": "CourseInstance",
            "courseMode": "onsite",
            "organizer": organizer,
            "provider": organizer,
            "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
            "eventStatus": STATUS.get(k.get("eventStatus", "scheduled"), STATUS["scheduled"]),
            "startDate": iso(k.get("datum"), k.get("uhrzeit")),
            "endDate": iso(k.get("datum_ende") or k.get("datum"), k.get("uhrzeit_ende")),
            "location": {"@type": "Place", "name": k.get("stadt"), "address": parse_addr(k.get("adresse"), k.get("stadt"))},
            "offers": {"@type": "Offer", "price": f"{int(k['preis'])}.00", "priceCurrency": "EUR",
                       "url": mit_quelle(k["buchungs_url"]), "category": "Kursgebühr pro Person",
                       "availability": verfuegbarkeit(k)},
        })
    node = {"@context": "https://schema.org", "@type": "Course", "@id": url + "#kurs",
            "url": url, "provider": organizer, "hasCourseInstance": inst}
    if name:
        node["name"] = name
    # eine Course je @id: statische Course-Auszeichnung der Seite wird mit dem Feed-Block verschmolzen (Marker STATIC haelt das Original fuer strip_course)
    static = _static_course(html, url)
    if static:
        merged = {k: v for k, v in static.items() if k != "@context"}
        merged.update({"@id": url + "#kurs", "url": url, "provider": organizer, "hasCourseInstance": inst})
        node = {"@context": "https://schema.org", **merged}
    if not node.get("description"):
        staedte = sorted({k.get("stadt") for k in termine if k.get("stadt")})
        node["description"] = (f"{node.get('name') or 'Kurs'} bei BWW: Präsenzkurs" + (f" in {', '.join(staedte)}" if staedte else "")
                               + ", Termine und Preis je Person im Buchungssystem.")
    node["_static"] = static
    return node

SSTART = "<!-- BWW-FEED-COURSE:STATIC "
SEND = " -->"
_LD = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)

def _static_course(html, url):
    """Statische Course-Auszeichnung (gleiche @id) der Seite: aus dem STATIC-Marker (schon gebacken) oder aus dem Seitenkopf."""
    m = re.search(re.escape(SSTART) + r"(.*?)" + re.escape(SEND), html, re.S)
    if m:
        try: return json.loads(m.group(1))
        except Exception: return None
    for x in _LD.finditer(html):
        try: j = json.loads(x.group(1))
        except Exception: continue
        if isinstance(j, dict) and j.get("@type") == "Course" and j.get("@id") == url + "#kurs": return j
    return None

def _drop_static(html, url):
    out = html
    for x in list(_LD.finditer(html)):
        try: j = json.loads(x.group(1))
        except Exception: continue
        if isinstance(j, dict) and j.get("@type") == "Course" and j.get("@id") == url + "#kurs" and CSTART not in html[max(0, x.start() - 300):x.start()]:
            out = out.replace(x.group(0), "", 1)
    return out

def inject_course(html, block, url=None):
    node = dict(block); static = node.pop("_static", None)
    url = url or node["url"]
    body = json.dumps(node, ensure_ascii=False, indent=1)
    marker = ""
    if static:
        marker = SSTART + json.dumps(static, ensure_ascii=False).replace("--", "\\u002d\\u002d") + SEND + "\n"
        html = _drop_static(html, url)
    payload = f'{CSTART}\n{marker}<script type="application/ld+json">\n{body}\n</script>\n{CEND}'
    if CSTART in html and CEND in html:
        return re.sub(re.escape(CSTART) + r".*?" + re.escape(CEND), lambda _: payload, html, flags=re.S)
    return html.replace("</body>", payload + "\n</body>", 1)

def strip_course(html):
    m = re.search(re.escape(CSTART) + r".*?" + re.escape(CEND), html, re.S)
    if m:
        sm = re.search(re.escape(SSTART) + r"(.*?)" + re.escape(SEND), m.group(0), re.S)
        if sm and '"@type": "Course"' not in html.replace(m.group(0), "") and '"@type":"Course"' not in html.replace(m.group(0), ""):
            try:
                static = json.loads(sm.group(1))
                html = html.replace("</head>", '<script type="application/ld+json">' + json.dumps(static, ensure_ascii=False, separators=(",", ":")) + "</script></head>", 1)
            except Exception:
                pass
    return re.sub(r"\n?" + re.escape(CSTART) + r".*?" + re.escape(CEND) + r"\n?", "\n", html, flags=re.S)

# ---- Sichtbare, statische Terminliste je Kursseite (T-271): steht im Roh-HTML fuer Crawler/ohne JS, booking.js ersetzt den Block beim Laden.
LSTART = "<!-- BWW-FEED-LISTE:START (auto-generiert) -->"
LEND = "<!-- BWW-FEED-LISTE:END -->"
_LIVE = re.compile(r'(<div id="live-termine"[^>]*>)(?:' + re.escape(LSTART) + r'.*?' + re.escape(LEND) + r')?(?:Termine (?:auf Anfrage\.|werden geladen …) )?', re.S)

def _de(d):
    y, m, t = (d or "").split("-")
    return f"{t}.{m}.{y}"

def liste_html(termine, limit=4):
    return LSTART + termin_zeilen(termine, limit) + LEND

def termin_zeilen(termine, limit=4):
    import html as H
    rows = []
    for k in sorted(termine, key=lambda x: (x.get("datum") or "", x.get("uhrzeit") or ""))[:limit]:
        d = _de(k["datum"]) + (f" – {_de(k['datum_ende'])}" if k.get("datum_ende") and k["datum_ende"] != k["datum"] else "")
        zeit = f"<small>{H.escape(k['uhrzeit'])} Uhr</small>" if k.get("uhrzeit") else ""
        preis = f"<b>{int(k['preis'])} €</b>" if k.get("preis") is not None else "<b></b>"
        ort = f"<small class=\"termin-ort\">{H.escape(k['stadt'])}</small>" if k.get("stadt") else ""
        # Ausgebucht (SEO-Pruefung 10.12.): kein Buchungslink, sondern Warteliste
        ziel, hinweis, knopf = k["buchungs_url"], "Termin ansehen / buchen", "Platz buchen"
        if k.get("ausgebucht"):
            ziel, hinweis, knopf = f"https://software-wippermann.de/warteliste?org=bww&termin={k['id']}", "Ausgebucht", "Warteliste"
        frei = k.get("plaetze_frei")
        if isinstance(frei, int) and frei > 0 and not k.get("ausgebucht"):
            hinweis += f" · {frei} Platz frei" if frei == 1 else f" · {frei} Plätze frei"   # nur wenn der Feed die Zahl liefert
        rows.append('<a class="termin-row" href="' + H.escape(mit_quelle(ziel)) + '" rel="noopener">'
                    f'<span class="termin-date"><b>{d}</b>{zeit}</span>'
                    f'<span class="termin-info"><b>{H.escape(termin_titel(k))}</b>{ort}</span>'
                    f'<span class="termin-meta">{preis}<small>{hinweis}</small></span><span class="termin-cta">{knopf}</span></a>')
    return "".join(rows)

def inject_liste(html, termine):
    """Mit Terminen: Liste zwischen Markern, Platzhaltertext entfaellt. Ohne Termine: Marker entfernt, 'Termine auf Anfrage.' bleibt."""
    m = _LIVE.search(html)
    if not m:
        return html
    neu = m.group(1) + (liste_html(termine) if termine else "Termine auf Anfrage. ")
    return html[:m.start()] + neu + html[m.end():]

def run_kursseiten(kdir, write):
    """--kursseiten <site/kurse>: alle Kursseiten (ausser Uebersicht/Terminliste) backen."""
    import glob
    req = urllib.request.Request(FEED, headers={"User-Agent": "BWW-Deploy-JSONLD/1.0 (+multiplikatorenstelle.de)"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            data = json.load(r)
        kurse = data.get("kurse", data if isinstance(data, list) else [])
        if not kurse:
            raise ValueError("0 Kurse")
    except Exception as e:
        # BL 16.11.: Feedausfall/-fehler = NICHTS schreiben (keine Seite veraendern, auch kein Entfernen des Course-JSON-LD), Exit 3 -> Workflow rot, Deploy laeuft nicht.
        sys.stderr.write(f"[kursseiten] Feed nicht nutzbar ({e}) -> nichts geschrieben, Abbruch (Exit 3)\n")
        sys.exit(3)
    organizer = organizer_from(data if isinstance(data, dict) else {})
    today = datetime.now(TZ).date()
    upcoming = [k for k in kurse if not is_past(k, today)]
    n = 0
    for p in sorted(glob.glob(os.path.join(kdir, "*", "index.html"))):
        slug = os.path.basename(os.path.dirname(p))
        if slug == "offene-kurse-worbis":
            continue
        if slug in AUSNAHMEN:        # BWW_KURSSEITEN_AUSNAHMEN=slug1,slug2: Seiten, die der Lauf NICHT anfasst (z. B. Messseite)
            sys.stderr.write(f"[kursseiten] Ausnahme, nicht angefasst: {slug}\n")
            continue
        h = open(p, encoding="utf-8").read()
        block = course_block(h, f"{SITE}/kurse/{slug}/", upcoming, organizer)
        out = inject_course(h, block, f"{SITE}/kurse/{slug}/") if block else strip_course(h)
        arten = course_arten(h)
        out = inject_liste(out, [k for k in upcoming if k.get("kursart") in arten and k.get("buchungs_url") and k.get("datum")])
        if block:
            n += 1
        if write and out != h:
            open(p, "w", encoding="utf-8").write(out)
    sys.stderr.write(f"[kursseiten] {n} Seiten mit CourseInstance\n")

# --- Dynamischer Preis im Title (Jurist 284 (2), 05.12.2026) ---------------------------------------
# "ab N EUR" nur, wenn der Preis JETZT aus dem Feed kommt: guenstigster kuenftiger, nicht abgesagter,
# nicht ausgebuchter Termin eines fuehrerscheingeeigneten Kurses in Leinefelde-Worbis (Endpreis je Person
# laut Feld "preis"). Kein Termin / Feed tot -> Preis WEG (fail-closed), nie ein alter Preis.
# Gleicher Wert steht sichtbar auf der Seite (Marker BWW-FEED-PREIS). Kein "guenstig"-Wort.
PREIS_ZIEL = "kurse/offene-kurse-worbis/index.html"
PSTART = "<!-- BWW-FEED-PREIS:START (auto-generiert) -->"
PEND = "<!-- BWW-FEED-PREIS:END -->"
_TITEL = "Erste-Hilfe-Kurs Führerschein Worbis (Eichsfeld)"

def naechster_fuehrerschein_termin(upcoming):
    """Frühester künftiger, nicht abgesagter, nicht ausgebuchter Führerschein-Termin in Worbis (datum, uhrzeit) oder None."""
    kand = []
    for k in upcoming:
        if not k.get("fuehrerschein_geeignet") or not re.search(r"worbis|leinefelde", k.get("stadt") or "", re.I):
            continue
        if k.get("ausgebucht") or (k.get("eventStatus") and k.get("eventStatus") != "scheduled"):
            continue
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", k.get("datum") or ""):
            kand.append((k["datum"], (k.get("uhrzeit") or "")[:5]))
    return min(kand) if kand else None

def fuehrerschein_preis(upcoming):
    preise = []
    for k in upcoming:
        if not k.get("fuehrerschein_geeignet"):
            continue
        if not re.search(r"worbis|leinefelde", k.get("stadt") or "", re.I):
            continue
        if k.get("ausgebucht") or (k.get("eventStatus") and k.get("eventStatus") != "scheduled"):
            continue
        try:
            p = float(k.get("preis"))
        except (TypeError, ValueError):
            continue
        if p > 0:
            preise.append(p)
    if not preise:
        return None
    p = min(preise)
    return int(p) if p == int(p) else None   # nur ganze Euro (sonst lieber kein Preis)

def preis_anwenden(html, preis, termin=None):
    """Setzt/entfernt den Preis in Title, og/twitter-Title, Meta-Description und sichtbarem Satz. Idempotent."""
    zusatz = f" ab {preis} €" if preis else ""
    t = re.escape(_TITEL)
    html = re.sub(r"(<title>" + t + r")(?: ab \d+ €)?( \| BWW)", lambda m: m.group(1) + zusatz + m.group(2), html)
    html = re.sub(r'((?:property="og:title"|name="twitter:title") content="' + t + r")(?: ab \d+ €)?( \| BWW)", lambda m: m.group(1) + zusatz + m.group(2), html)
    html = re.sub(r"Führerschein-Kurs(?: ab \d+ €)?, Einzelplätze", "Führerschein-Kurs" + zusatz + ", Einzelplätze", html)
    nt = ""
    if preis and termin:
        d = termin[0].split("-")
        nt = f" Nächster Termin: {d[2]}.{d[1]}.{d[0]}" + (f", {termin[1]} Uhr" if re.fullmatch(r"\d{2}:\d{2}", termin[1] or "") else "") + " in Leinefelde-Worbis."
    sicht = (f'<p class="preis-hinweis">Führerschein-Kurs (Erste-Hilfe-Ausbildung): ab {preis} € pro Person.{nt}</p>' if preis else "")
    html = re.sub(re.escape(PSTART) + r".*?" + re.escape(PEND), lambda m: PSTART + sicht + PEND, html, flags=re.S)
    return html

# ---- Offene Kurse Worbis: sichtbare Liste der naechsten 3 buchbaren Termine + passendes Event-Schema (BL-05.12-Z15).
# Schema nur zu SICHTBAREM Text: Liste und JSON-LD entstehen aus derselben Auswahl, im selben Marker.
# Fail-closed: Feed tot / 0 Termine / keine buchbaren Termine -> Marker leer (Liste und Schema weg).
TSTART = "<!-- BWW-FEED-TERMINE:START (auto-generiert) -->"
TEND = "<!-- BWW-FEED-TERMINE:END -->"
N_SICHTBAR = 6
OFFER_AVAILABILITY = "https://schema.org/InStock"

def buchbare_worbis_termine(upcoming):
    """Kuenftige, nicht abgesagte, nicht ausgebuchte Termine in Leinefelde-Worbis mit Buchungslink, ganzzahligem
    Preis > 0 und gueltigem Datum, nach Datum/Uhrzeit sortiert. Alles Unklare faellt heraus (fail-closed)."""
    out = []
    for k in upcoming:
        if not re.search(r"worbis|leinefelde", k.get("stadt") or "", re.I):
            continue
        if k.get("ausgebucht") is not False:
            continue
        if k.get("eventStatus") and k.get("eventStatus") != "scheduled":
            continue
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", k.get("datum") or "") or not k.get("buchungs_url") or not (k.get("titel") or "").strip():
            continue
        try:
            p = float(k.get("preis"))
        except (TypeError, ValueError):
            continue
        if p > 0 and p == int(p):
            out.append(k)
    return sorted(out, key=lambda x: (x["datum"], x.get("uhrzeit") or ""))

def termine_block(upcoming, organizer, limit=N_SICHTBAR):
    """Inhalt fuer den Marker BWW-FEED-TERMINE: sichtbare Liste + Event-JSON-LD derselben Termine, oder ''."""
    sel = buchbare_worbis_termine(upcoming)[:limit]
    if not sel or organizer is None:
        return ""
    events = []
    for k in sel:
        ev = to_event(k, organizer)
        ev["offers"] = dict(ev["offers"], availability=OFFER_AVAILABILITY)
        events.append(ev)
    ld = json.dumps({"@context": "https://schema.org", "@graph": events}, ensure_ascii=False, indent=1)
    return ('<section class="section" id="naechste-termine"><div class="section-head"><span class="eyebrow">Nächste Termine</span>'
            '<h2>Die nächsten buchbaren Termine in Leinefelde-Worbis</h2></div>'
            '<div class="termine-list">' + termin_zeilen(sel, limit) + '</div>'
            '<p class="form-hint termine-veranstalter">Veranstalter: BWW UG (haftungsbeschränkt), Worbiser Straße 2, 37115 Duderstadt · <a href="/impressum/">Impressum</a> · <a href="/agb/">AGB</a> · <a href="/widerruf/">Widerrufsbelehrung</a>. Preise je Person.</p>'
            '<p class="form-hint termine-veranstalter">Ob und in welcher Höhe dein Unfallversicherungsträger (Berufsgenossenschaft, Unfallkasse) die Kosten übernimmt, entscheidet der Träger. Wir sagen keine Kostenübernahme zu; bitte klär das vor der Buchung mit deinem Träger. Kontakt für Fragen: Telefon 05527 7487518, E-Mail info@multiplikatorenstelle.de.</p>'
            '<p class="termine-mehr"><a href="/kurse/#live-termine">Alle offenen Termine ansehen</a></p></section>\n'
            '<script type="application/ld+json">\n' + ld + '\n</script>')

def termine_anwenden(html, upcoming, organizer=None):
    """Setzt/leert den Marker. Fehlt der Marker auf der Seite, bleibt die Seite unveraendert. Idempotent (kein Zeitstempel)."""
    inhalt = termine_block(upcoming, organizer) if upcoming else ""
    return re.sub(re.escape(TSTART) + r".*?" + re.escape(TEND), lambda m: TSTART + inhalt + TEND, html, flags=re.S)

# ---- llms.txt: Bot-gespeister Abschnitt "Offene Kurse in Leinefelde-Worbis" (nur Feed-Fakten, keine Anerkennungs-/BG-Aussagen).
LLSTART = "<!-- BWW-FEED-LLMS:START (auto-generiert) -->"
LLEND = "<!-- BWW-FEED-LLMS:END -->"

def llms_abschnitt(upcoming, today=None):
    sel = buchbare_worbis_termine(upcoming) if upcoming else []
    if not sel:
        return ""
    today = today or datetime.now(TZ).date()
    arten = {}
    for k in sel:                                   # sel ist nach Datum sortiert -> erster je Art = naechster Termin
        a = arten.setdefault(k.get("kursart") or anzeige_titel(k["titel"]), {"next": k, "min": int(float(k["preis"]))})
        a["min"] = min(a["min"], int(float(k["preis"])))
    zeilen = []
    for a in arten.values():
        k = a["next"]
        uhr = f", {k['uhrzeit']} Uhr" if re.fullmatch(r"\d{2}:\d{2}", k.get("uhrzeit") or "") else ""
        zeilen.append(f"- {anzeige_titel(k['titel'])}: nächster Termin {_de(k['datum'])}{uhr}, ab {a['min']} €")
    adr = next((k.get("adresse") for k in sel if (k.get("adresse") or "").strip()), None)
    ort = f"Kursort: {adr.strip()}" if adr else "Kursort: Leinefelde-Worbis"
    return ("## Offene Kurse in Leinefelde-Worbis\n\n"
            f"Stand: {today.isoformat()} (aus dem Buchungssystem). Buchbare Termine: {len(sel)}.\n{ort}\n\n"
            + "\n".join(zeilen) +
            "\n\nAlle Termine und Buchung: https://www.multiplikatorenstelle.de/kurse/offene-kurse-worbis/\n")

def llms_anwenden(text, upcoming):
    inhalt = llms_abschnitt(upcoming)
    return re.sub(re.escape(LLSTART) + r".*?" + re.escape(LLEND), lambda m: LLSTART + ("\n" + inhalt if inhalt else "") + LLEND, text, flags=re.S)

def llms_nachziehen(target, upcoming):
    """Beim Lauf fuer die Worbis-Kursseite wird die llms.txt der Site-Wurzel mitgepflegt (kein eigener Workflow-Schritt noetig).
    upcoming=None -> Abschnitt leeren (fail-closed)."""
    root = target.replace("\\", "/")[:-len(PREIS_ZIEL)]
    p = root + "llms.txt"
    if not os.path.exists(p):
        return
    with open(p, encoding="utf-8") as f:
        alt = f.read()
    neu = llms_anwenden(alt, upcoming)
    if neu != alt:
        with open(p, "w", encoding="utf-8") as f:
            f.write(neu)

def ist_llms(target):
    return os.path.basename((target or "").replace("\\", "/")) == "llms.txt"

# ---- Startseite (Auftritt 25.12.2026): Terminzeilen, naechster Termin je Ausbildungsstufe, eine Rueckmeldung.
# Eigene Marker statt id="live-termine": Die Terminzeilen haben einen anderen Aufbau als auf den Unterseiten.
# assets/start.js baut dieselben Zeilen im Browser aus dem Live-Feed (Gleichstand prueft tests/startseite-auftritt-25-12.test.mjs
# auf gh-pages). Aendert sich hier der Aufbau, dort mitziehen.
SSTERMINE = ("<!-- BWW-START-TERMINE:START (auto-generiert) -->", "<!-- BWW-START-TERMINE:END -->")
SSSTIMMEN = ("<!-- BWW-START-STIMMEN:START (auto-generiert) -->", "<!-- BWW-START-STIMMEN:END -->")
START_WEG = {"LK1": ("LK1",), "LK2": ("LK2",), "LKF": ("LKF", "LKFK")}
START_LEER = ('<li class="leer">Die Termine lassen sich gerade nicht laden. Ruf uns an: <a href="tel:+4955277487518">05527 7487518</a></li>')
START_KEINE = '<li class="leer">Gerade steht kein freier Termin fest. <a href="/inhouse-kurse/#anfrage">Frag einen Wunschtermin an.</a></li>'
FEED_STIMMEN = os.environ.get("BWW_FEED_STIMMEN") or "https://software-wippermann.de/api/bewertungen?org=bww"
_MON = ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."]
_WOT = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"]

def weg_marker(stufe):
    return f"<!-- BWW-START-WEG-{stufe}:START (auto-generiert) -->", f"<!-- BWW-START-WEG-{stufe}:END -->"

def ist_neue_startseite(html):
    return SSTERMINE[0] in html and SSTERMINE[1] in html

def zwischen(html, marker, inhalt):
    return re.sub(re.escape(marker[0]) + r".*?" + re.escape(marker[1]), lambda _: marker[0] + inhalt + marker[1], html, flags=re.S)

def freie_termine(upcoming):
    """Kuenftige, buchbare Termine (nicht ausgebucht, nicht abgesagt), nach Datum und Uhrzeit sortiert."""
    frei = [k for k in upcoming if k.get("buchungs_url") and k.get("datum") and not k.get("ausgebucht")
            and k.get("eventStatus") in (None, "scheduled")]
    return sorted(frei, key=lambda x: (x["datum"], x.get("uhrzeit") or ""))

def _tm(d):
    return f"{int(d[8:10])}. {_MON[int(d[5:7]) - 1]}"

def start_zeitraum(k):
    """'16. Jan. 2027', '13.–21. März 2027', '31. Jan. – 21. Feb. 2027'"""
    a, b = k["datum"], k.get("datum_ende") or k["datum"]
    if a == b:
        return f"{_tm(a)} {a[:4]}"
    if a[:7] == b[:7]:
        return f"{int(a[8:10])}.–{_tm(b)} {b[:4]}"
    return f"{_tm(a)}{'' if a[:4] == b[:4] else ' ' + a[:4]} – {_tm(b)} {b[:4]}"

def start_unterzeile(k):
    """Kurstage (bis 4 einzeln, sonst von bis), Uhrzeit, Ort."""
    tage = sorted({t["datum"] for t in (k.get("termine") or []) if t and t.get("datum")}) or [k["datum"]]
    ende = k.get("datum_ende") or k["datum"]
    kurz = lambda d: f"{d[8:10]}.{d[5:7]}."
    if ende == k["datum"]:
        wann = f"{_WOT[date.fromisoformat(k['datum']).weekday()]}, {_de(k['datum'])}"
    elif 1 < len(tage) <= 4 and tage[0][:4] == tage[-1][:4]:
        wann = ", ".join(kurz(d) for d in tage[:-1]) + " und " + _de(tage[-1])
    else:
        wann = f"{_de(k['datum'])} bis {_de(ende)}"
    teile = [wann]
    if k.get("uhrzeit"):
        teile.append(k["uhrzeit"] + (f"–{k['uhrzeit_ende']}" if k.get("uhrzeit_ende") else "") + " Uhr")
    if k.get("stadt"):
        teile.append(k["stadt"])
    frei = k.get("plaetze_frei")
    if isinstance(frei, int) and frei > 0:
        teile.append("1 Platz frei" if frei == 1 else f"{frei} Plätze frei")
    return ", ".join(teile)

def start_preis(k):
    return f"{int(k['preis'])}\u00a0€" if k.get("preis") is not None else ""

def start_zeilen(frei, limit=4):
    import html as H
    e = lambda s: H.escape(s, quote=True).replace("&#x27;", "'")
    return "".join(
        f'<li><b class="dat">{_tm(k["datum"])}</b><div class="was"><h3>{e(termin_titel(k))}</h3><p>{e(start_unterzeile(k))}</p></div>'
        f'<b class="preis">{start_preis(k)}</b><a class="kn2 klein" href="{e(mit_quelle(k["buchungs_url"]))}" '
        f'aria-label="Platz buchen: {e(termin_titel(k))}, {_tm(k["datum"])}">Platz buchen</a></li>' for k in frei[:limit])

def start_weg(frei, arten):
    k = next((x for x in frei if x.get("kursart") in arten and x.get("preis") is not None), None)
    return f"<b>{start_preis(k)} je Person</b><br>{start_zeitraum(k)}" if k else "Termine auf Anfrage"

def start_stimme():
    """Die aussagekraeftigste (laengste, 60 bis 280 Zeichen) freigegebene Rueckmeldung im Wortlaut; '' wenn keine passt.
    None = Abruf fehlgeschlagen, dann bleibt der letzte Stand (start.js nimmt eine zurueckgezogene Stimme sofort heraus)."""
    import html as H
    try:
        req = urllib.request.Request(FEED_STIMMEN, headers={"User-Agent": "BWW-Deploy-JSONLD/1.0 (+multiplikatorenstelle.de)"})
        with urllib.request.urlopen(req, timeout=25) as r:
            liste = json.load(r)["bewertungen"]
    except Exception as e:
        sys.stderr.write(f"[startseite] Rueckmeldungen nicht abrufbar ({e}), letzter Stand bleibt\n")
        return None
    texte = [(" ".join(str(b.get("text") or "").split()), str(b.get("name") or "").strip()) for b in liste]
    texte = [t for t in texte if 60 <= len(t[0]) <= 280]
    if not texte:
        return ""
    text, name = max(texte, key=lambda t: len(t[0]))
    return (f'<figure class="stimmen"><blockquote>„{H.escape(text, quote=False)}“</blockquote>'
            f'<figcaption>{H.escape(name or "Teilnehmer:in", quote=False)}, Auszug aus den Rückmeldungen. <a href="/inhouse-kurse/#stimmen">Weitere Rückmeldungen</a></figcaption></figure>')

def startseite_anwenden(html, frei, stimme=None, limit=4, leer=START_KEINE):
    html = zwischen(html, SSTERMINE, start_zeilen(frei, limit) or leer)
    for stufe, arten in START_WEG.items():
        html = zwischen(html, weg_marker(stufe), start_weg(frei, arten))
    return html if stimme is None else zwischen(html, SSSTIMMEN, stimme)

# Seiten, die KEINE sichtbare Terminliste tragen: dort kein Event-Graph (siehe main). Pfadende, "/"-getrennt.
OHNE_SICHTBARE_TERMINE = ("kurse/offene-kurse-worbis/index.html",)


def main():
    args = sys.argv[1:]
    if args and args[0] == "--kursseiten":
        if PRERENDER:
            run_kursseiten(args[1], "--write" in args)
        else:
            sys.stderr.write("[PRERENDER=False] Kursseiten: nichts zu tun.\n")
        return

    # PRERENDER=False: Block entfernen statt bauen, Stempel löschen, fertig. Kein Feed-Abruf nötig.
    if not PRERENDER:
        target = args[0] if args and not args[0].startswith("--") else None
        if target and "--write" in args:
            with open(target, encoding="utf-8") as f:
                html = f.read()
            with open(target, "w", encoding="utf-8") as f:
                f.write(llms_anwenden(html, None) if ist_llms(target) else termine_anwenden(strip(html), None))
            if "--stamp" in args:
                sp = args[args.index("--stamp") + 1]
                if os.path.exists(sp):
                    os.remove(sp)
                state_path = os.path.join(os.path.dirname(sp) or ".", "termine-bewegung.json")
                if os.path.exists(state_path):
                    os.remove(state_path)
            sys.stderr.write("[PRERENDER=False] Auszeichnung entfernt, Stempel gelöscht. Termine bleiben live per JS.\n")
        else:
            sys.stderr.write("[PRERENDER=False] Prerender abgeschaltet — nichts zu tun.\n")
        return
    # FRISCHE-WÄCHTER (nicht verhandelbar): toter/leerer Feed -> ABBRUCH, kein Schreiben,
    # Exit!=0, damit der Deploy-Schritt den letzten guten Stand stehen lässt (nie leer pushen).
    # Exit-Code 3 = "Feed tot/leer, Bau abgebrochen". BEWUSST NICHT 2 — im Termin-Verbund ist
    # 2 = "nicht messbar" (Prüfskript), das darf nicht mit "Feed weg" (Bau) kollidieren.
    # FRISCHEWACHE: toter/leerer Feed -> NICHT einfach "letzten Stand behalten" (fail-open), sondern
    # den vorhandenen Block strippen, wenn er nicht beweisbar frisch (< N_DAYS) ist (fail-closed).
    try:
        graph, n, hashes, spaetester = build_graph()
    except Exception as e:
        _fail_closed(args, f"Feed nicht abrufbar ({e})", N_DAYS)
    if n == 0:
        _fail_closed(args, "Feed lieferte 0 Kurse", N_DAYS)

    # --max N: nur die N frühesten künftigen Termine in die Auszeichnung (Startseite zeigt sichtbar nur
    # so viele; Strukturdaten sollen dem sichtbaren Inhalt entsprechen, die volle Liste bleibt auf /kurse/
    # und /kurse/offene-kurse-worbis/). Frischewache/Stempel arbeiten weiter mit der vollen Anzahl n.
    if "--max" in args:
        mx = int(args[args.index("--max") + 1])
        if mx > 0:
            graph["@graph"] = sorted(graph["@graph"], key=lambda e: e.get("startDate", ""))[:mx]
    block = json.dumps(graph, ensure_ascii=False, indent=1)
    target = args[0] if args else None
    if not target or target == "--print":
        print(block)
        sys.stderr.write(f"\n[{n} Events generiert]\n")
        return

    with open(target, encoding="utf-8") as f:
        html = f.read()
    neue_startseite = ist_neue_startseite(html)
    if neue_startseite:   # Auszeichnung = genau die sichtbaren Zeilen
        zeilen = int(args[args.index("--max") + 1]) if "--max" in args else 4
        frei = freie_termine(LETZTE_UPCOMING)
        graph["@graph"] = [to_event(k, LETZTE_ORG) for k in frei[:zeilen]]
    global SEITENBILD
    SEITENBILD = seitenbild_aus(html)
    for ev in graph["@graph"]:
        ev["image"] = SEITENBILD
    block = json.dumps(graph, ensure_ascii=False, indent=1)
    if ist_llms(target):
        out = llms_anwenden(html, LETZTE_UPCOMING)
        if "--write" in args:
            with open(target, "w", encoding="utf-8") as f:
                f.write(out)
            sys.stderr.write(f"[geschrieben: {target}, {len(buchbare_worbis_termine(LETZTE_UPCOMING))} buchbare Termine]\n")
        else:
            sys.stdout.write(out)
        return
    gen_at = datetime.now(TZ).isoformat(timespec="seconds")   # (①) Block traegt seinen Erzeugungszeitpunkt
    if target.replace("\\", "/").endswith(OHNE_SICHTBARE_TERMINE):
        # Schema nur zu sichtbarem Text (BL 18.11.): der volle Event-Graph (EVENTS-Marker) wird hier nicht geschrieben und
        # ein vorhandener Block entfernt. Stattdessen traegt die Seite Liste + Schema der naechsten 3 Termine im
        # Marker BWW-FEED-TERMINE (siehe termine_anwenden), beides aus derselben Auswahl. Der
        # Frischestempel (unten) bleibt unveraendert: er ist die Frischewache des ganzen Jobs.
        out = strip(html)
    else:
        out = inject(html, block, gen_at)
    if target.replace("\\", "/").endswith(PREIS_ZIEL):
        out = preis_anwenden(out, fuehrerschein_preis(LETZTE_UPCOMING), naechster_fuehrerschein_termin(LETZTE_UPCOMING))
        out = termine_anwenden(out, LETZTE_UPCOMING, LETZTE_ORG)
    ziel = target.replace("\\", "/")
    if neue_startseite:
        out = startseite_anwenden(out, frei, start_stimme(), zeilen)
    elif ziel.endswith("kurse/index.html") or ziel in ("index.html", "site/index.html"):
        # Kursuebersicht und Startseite ohne Skript: die naechsten Termine mit freien Plaetzen stehen im HTML
        frei = [k for k in LETZTE_UPCOMING if k.get("buchungs_url") and k.get("datum") and not k.get("ausgebucht")
                and (k.get("eventStatus") in (None, "scheduled"))]
        m = _LIVE.search(out)
        if m and frei:
            out = out[:m.start()] + m.group(1) + liste_html(frei, 8 if ziel.endswith("kurse/index.html") else 4) + out[m.end():]
    write = "--write" in args
    if write:
        with open(target, "w", encoding="utf-8") as f:
            f.write(out)
        sys.stderr.write(f"[geschrieben: {target}, {n} Events]\n")
        if target.replace("\\", "/").endswith(PREIS_ZIEL):
            llms_nachziehen(target, LETZTE_UPCOMING)
    else:
        sys.stdout.write(out)
        sys.stderr.write(f"[DRY-RUN {target}: {n} Events, kein Schreiben]\n")

    # Extern prüfbarer Frischestempel (nur bei nachweislich frischem Feed geschrieben).
    # Zeile 1 = gemeinsamer Wächter-Kontrakt: <iso-mit-Zone>\t<anzahl> (Monitore parst NUR die).
    # Danach additive #-Kommentarzeilen (u.a. Frozen-Detection, Mechanik von erstehilfe-duderstadt.de).
    if "--stamp" in args:
        sp = args[args.index("--stamp") + 1]
        ts = datetime.now(TZ).isoformat(timespec="seconds")
        today_iso = date.today().isoformat()
        # Bewegungs-State neben dem Stempel (termine-bewegung.json), im Repo versioniert. Kein
        # externer Speicher: der Repo-Checkout liefert den letzten Stand. Landet auf gh-pages
        # (nicht auf dem Trigger-Branch main) -> kein Selbst-Ausloesen des Workflows.
        state_path = os.path.join(os.path.dirname(sp) or ".", "termine-bewegung.json")
        alt = {}
        try:
            alt = json.load(open(state_path, encoding="utf-8"))
        except (OSError, ValueError):
            pass
        alt_hashes = alt.get("hashes", {}) if isinstance(alt, dict) else {}
        # BEWEGUNG = mind. eine id NEU oder GEAENDERT. Reines Wegfallen (id war da, jetzt weg)
        # zaehlt NICHT -> Zeitablauf, keine Redaktion. Erst-Lauf (kein State) = Bewegung heute.
        bewegt = (not alt_hashes) or any(nid not in alt_hashes or hashes[nid] != alt_hashes[nid]
                                         for nid in hashes)
        bewegung_zuletzt = today_iso if bewegt else alt.get("bewegung_zuletzt", today_iso)
        unv_tage = (date.fromisoformat(today_iso) - date.fromisoformat(bewegung_zuletzt)).days
        with open(state_path, "w", encoding="utf-8") as f:
            json.dump({"bewegung_zuletzt": bewegung_zuletzt, "hashes": hashes}, f,
                      ensure_ascii=False, sort_keys=True)
        lines = [f"{ts}\t{n}",
                 "# startdate_ausgezeichnet=ja",
                 f"# bewegung_zuletzt={bewegung_zuletzt}",
                 f"# unveraendert_seit_tagen={unv_tage}",
                 f"# spaetester_termin={spaetester}"]
        with open(sp, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        # Frozen-Warnung: ab 10 Tagen ohne Termin-Bewegung WARNEN, NICHT blockieren (fremder Fehler
        # darf den Deploy nicht kippen). Dead/leer bleibt exit 3; eingefroren ist nur eine Warnung.
        if unv_tage >= 10:
            print(f"::warning::Termine seit {unv_tage} Tagen ohne Bewegung (letzte am {bewegung_zuletzt}) — moeglicherweise eingefrorener Feed, Neubauen hilft nicht.")
        sys.stderr.write(f"[Stempel: {sp} @ {ts}, {n} Events, bewegung_zuletzt={bewegung_zuletzt}, unveraendert_seit_tagen={unv_tage}]\n")

if __name__ == "__main__":
    main()
