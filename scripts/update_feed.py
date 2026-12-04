#!/usr/bin/env python3
"""Met à jour data/veille.json à partir de plusieurs flux RSS (veille Zero Trust).

Lancé par la GitHub Action .github/workflows/veille-rss.yml.
Uniquement la bibliothèque standard : rien à installer.
"""
import email.utils
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

OUTPUT = Path(__file__).resolve().parent.parent / "data" / "veille.json"
MAX_ITEMS = 15

# (nom affiché, URL, filtrer par mots-clés ?)
# Google News est déjà ciblé par la requête ; les sites de sécurité sont filtrés.
SOURCES = [
    ("Google News", "https://news.google.com/rss/search?q=%22Zero+Trust%22+OR+ZTNA&hl=fr&gl=FR&ceid=FR:fr", False),
    ("Google News", "https://news.google.com/rss/search?q=%22Zero+Trust+Network+Access%22&hl=en-US&gl=US&ceid=US:en", False),
    ("The Hacker News", "https://feeds.feedburner.com/TheHackersNews", True),
    ("BleepingComputer", "https://www.bleepingcomputer.com/feed/", True),
    ("Dark Reading", "https://www.darkreading.com/rss.xml", True),
    ("Help Net Security", "https://www.helpnetsecurity.com/feed/", True),
    ("SecurityWeek", "https://www.securityweek.com/feed/", True),
]
KEYWORDS = re.compile(r"zero[\s-]?trust|\bztna\b|\bsase\b|\bsse\b|microsegment|micro-segment", re.I)
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; veille-portfolio/1.0; +https://nhamit160.github.io)"}


def fetch(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read()


def clean(text, limit=None):
    text = html.unescape(re.sub(r"<[^>]+>", " ", text or ""))
    text = re.sub(r"\s+", " ", text).strip()
    if limit and len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0] + "…"
    return text


def parse_date(value):
    if not value:
        return None
    try:
        return email.utils.parsedate_to_datetime(value).astimezone(timezone.utc)
    except (TypeError, ValueError):
        pass
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    except ValueError:
        return None


def parse(name, raw, filtered):
    root = ET.fromstring(raw)
    items = []
    for it in root.iter("item"):
        title = clean(it.findtext("title"))
        link = (it.findtext("link") or "").strip()
        desc = it.findtext("description") or ""
        source = name
        src = it.find("source")
        if name == "Google News":
            # Google News : « Titre - Média » ; la description ne fait que répéter le titre
            if src is not None and src.text:
                source = src.text.strip()
                suffix = " - " + source
                if title.endswith(suffix):
                    title = title[: -len(suffix)]
            desc = ""
        if not title or not link.startswith(("https://", "http://")):
            continue
        if filtered and not KEYWORDS.search(title + " " + desc):
            continue
        date = parse_date(it.findtext("pubDate"))
        items.append({
            "title": title,
            "link": link,
            "source": source,
            "date": date.isoformat() if date else None,
            "summary": clean(desc, 220),
        })
    return items


def main():
    collected, errors = [], []
    for name, url, filtered in SOURCES:
        try:
            got = parse(name, fetch(url), filtered)
            print(f"{name}: {len(got)} article(s) retenu(s)")
            collected.extend(got)
        except Exception as exc:  # une source en panne ne doit pas bloquer les autres
            errors.append(f"{name}: {exc}")
            print(f"{name}: ÉCHEC ({exc})", file=sys.stderr)

    # dédoublonnage par titre normalisé, puis tri du plus récent au plus ancien
    seen, unique = set(), []
    for item in collected:
        key = re.sub(r"\W+", "", item["title"].lower())
        if key not in seen:
            seen.add(key)
            unique.append(item)
    unique.sort(key=lambda i: i["date"] or "", reverse=True)
    unique = unique[:MAX_ITEMS]

    if not unique:
        # On garde l'ancien fichier plutôt que de publier un flux vide
        print("Aucun article récupéré : data/veille.json n'est pas modifié.", file=sys.stderr)
        return 0

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps({
        "updated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "items": unique,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(unique)} article(s) écrits dans {OUTPUT}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
