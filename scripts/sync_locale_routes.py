#!/usr/bin/env python3
"""Synchronize localized canonicals, language selectors and sitemap alternates.

Run with --write only after the French and German page sets exist. The script
uses the Spanish pages' existing CA/EN hreflang links as the source of truth.
"""

from __future__ import annotations

import argparse
from datetime import date
import html
import json
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import urljoin, urlsplit
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://costabravamusicevents.com"
LANGS = ("es", "ca", "en", "fr", "de")
OG_LOCALES = {"es": "es_ES", "ca": "ca_ES", "en": "en_GB", "fr": "fr_FR", "de": "de_DE"}
LANG_NAMES = {"es": "Español", "ca": "Català", "en": "English", "fr": "Français", "de": "Deutsch"}
PUBLISHED_BLOG_ARTICLES = (
    {
        "name": "blog-wedding-dj-live-music",
        "date_published": "2026-11-24",
        "date_modified": "2026-12-20",
        "routes": {
            "es": "/es/blog-planificacion-musica-dj-directo-boda-costa-brava.html",
            "ca": "/ca/blog-planificacio-musical-dj-directe-casament-costa-brava.html",
            "en": "/en/blog-wedding-music-running-order-dj-live-music.html",
            "fr": "/fr/blog-wedding-music-running-order-dj-live-music.html",
            "de": "/de/blog-wedding-music-running-order-dj-live-music.html",
        },
        "sitemap": True,
        "allow_new_sitemap_routes": True,
    },
    {
        "name": "blog-one-team-or-separate-wedding-production",
        "date_published": "2026-12-01",
        "date_modified": "2026-12-20",
        "routes": {
            "es": "/es/blog-dj-sonido-iluminacion-un-equipo-boda.html",
            "ca": "/ca/blog-dj-so-illuminacio-un-equip-casament.html",
            "en": "/en/blog-one-team-or-separate-wedding-dj-sound-lighting.html",
            "fr": "/fr/blog-one-team-or-separate-wedding-dj-sound-lighting.html",
            "de": "/de/blog-one-team-or-separate-wedding-dj-sound-lighting.html",
        },
        "sitemap": True,
        "allow_new_sitemap_routes": True,
    },
    {
        "name": "blog-find-wedding-dj-sound-girona",
        "date_published": "2026-12-08",
        "date_modified": "2026-12-20",
        "routes": {
            "es": "/es/blog-donde-encontrar-dj-sonido-boda-girona.html",
            "ca": "/ca/blog-on-trobar-dj-so-casament-girona.html",
            "en": "/en/blog-where-to-find-wedding-dj-sound-girona.html",
            "fr": "/fr/blog-where-to-find-wedding-dj-sound-girona.html",
            "de": "/de/blog-where-to-find-wedding-dj-sound-girona.html",
        },
        "sitemap": True,
        "allow_new_sitemap_routes": True,
    },
    {
        "name": "blog-cost-dj-sound-lighting-150-guests",
        "date_published": "2026-12-15",
        "date_modified": "2026-12-20",
        "routes": {
            "es": "/es/blog-cuanto-cuesta-dj-sonido-iluminacion-boda-150-invitados-costa-brava.html",
            "ca": "/ca/blog-quant-costa-dj-so-illuminacio-casament-150-convidats-costa-brava.html",
            "en": "/en/blog-wedding-dj-sound-lighting-cost-150-guests-costa-brava.html",
            "fr": "/fr/blog-wedding-dj-sound-lighting-cost-150-guests-costa-brava.html",
            "de": "/de/blog-wedding-dj-sound-lighting-cost-150-guests-costa-brava.html",
        },
        "sitemap": True,
        "allow_new_sitemap_routes": True,
    },
)
SELECTOR_LABELS = {
    "es": "Seleccionar idioma",
    "ca": "Selecciona la llengua",
    "en": "Change language",
    "fr": "Choisir la langue",
    "de": "Sprache auswählen",
}
ENGLISH_STOPWORDS = {
    "and", "the", "for", "with", "that", "this", "from", "are", "is", "on", "at", "to", "your", "you", "we", "our", "it", "as", "when", "what", "how", "can", "will", "be", "of", "by", "in", "or", "not", "into", "its", "which", "where", "those", "their", "they", "who", "about", "more", "than", "also", "because", "if", "but", "while", "there", "every", "one", "all", "each", "any", "some", "have", "has", "had", "do", "does", "did", "should", "would", "could", "must", "through", "after", "before", "during", "between", "both", "many", "much", "these", "such", "without", "around", "part", "then", "here", "now", "first", "next", "only", "even", "an", "a", "was", "were", "been", "being", "may", "might", "am", "us", "them", "he", "she", "whom", "whose", "why", "no", "nor", "too", "very", "just", "again", "against", "above", "below", "further", "once", "shall", "don", "doesn", "didn", "isn", "aren", "wasn", "weren", "won", "wouldn", "couldn", "shouldn", "mustn", "hasn", "haven", "hadn", "im", "youre", "were", "theyre", "its", "theres", "thats", "whats", "whens", "wheres", "hows", "whys", "lets", "youve", "weve", "theyve", "youll", "well", "theyll", "youre", "theyre", "we're", "you're", "they're", "it's", "that's", "there's", "what's", "who's", "let's", "we'll", "you'll", "they'll", "we've", "you've", "they've", "can't", "won't", "don't", "doesn't", "didn't", "isn't", "aren't", "wasn't", "weren't", "wouldn't", "couldn't", "shouldn't", "mustn't", "hasn't", "haven't", "hadn't"
}
TARGET_STOPWORDS = {
    "fr": {"le", "la", "les", "de", "des", "du", "et", "pour", "avec", "dans", "une", "un", "qui", "est", "sont", "nous", "vous", "votre", "vos", "au", "aux", "sur", "par", "tout", "tous", "cette", "ce", "ces", "plus", "comme", "mais", "en", "il", "elle", "ils", "elles", "leur", "leurs", "sans", "chez", "entre", "aussi", "être", "fait", "peut", "doit", "comment", "chaque", "lorsque", "afin", "ainsi", "bien", "même", "se", "sa", "son", "ses", "à", "où", "quoi", "quand", "car", "donc"},
    "de": {"der", "die", "das", "den", "dem", "des", "ein", "eine", "einer", "einem", "einen", "und", "für", "mit", "in", "ist", "sind", "nicht", "wir", "sie", "ihr", "ihre", "unser", "unsere", "bei", "wie", "was", "wird", "werden", "kann", "können", "um", "ohne", "nach", "auch", "als", "zu", "von", "im", "an", "auf", "sich", "eine", "eines", "einem", "einen", "wenn", "dass", "weil", "aber", "oder", "mehr", "alle", "jeder", "jedem", "dieser", "diese", "dieses", "diesen", "damit", "so", "doch", "sollte", "sollten", "könnte", "würde", "vor", "über", "unter", "zwischen", "durch", "bis", "nachdem", "bevor", "dann", "dort", "hier", "sehr", "man", "haben", "hat", "hatte", "sind", "war", "waren", "denn", "deshalb", "dabei", "dazu", "dafür", "darauf", "diese", "dieses", "diesem", "deren", "dessen", "welche", "welcher", "welches", "welchen", "was", "wie", "wann", "wo", "warum", "wer", "wen", "wem", "wessen", "keine", "keinen", "keinem", "kein", "nur", "noch", "bereits", "immer", "wieder", "sowie", "beim", "zum", "zur", "vom", "ins", "ans", "aufs", "statt", "genau", "gut", "besser", "am", "aus", "über"},
}
ENGLISH_DATE_PATTERN = re.compile(
    r"\b\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b",
    re.I,
)
SHARED_PROPER_NAMES = {"la cala navega", "bcn en las alturas", "flan sin nata", "can marc", "bodalia"}


def attribute(tag: str, name: str) -> str | None:
    match = re.search(rf'\b{re.escape(name)}\s*=\s*(["\'])(.*?)\1', tag, re.I | re.S)
    return match.group(2) if match else None


def route_from_url(value: str) -> str:
    path = urlsplit(value).path or "/"
    return path if path.startswith("/") else "/" + path


def file_for_route(route: str) -> Path:
    if route == "/":
        return ROOT / "index.html"
    if route.endswith("/"):
        route += "index.html"
    return ROOT / route.lstrip("/")


def canonical_route(path: Path) -> str:
    source = path.read_text(encoding="utf-8")
    match = re.search(r'<link\b(?=[^>]*\brel=["\']canonical["\'])[^>]*>', source, re.I)
    href = attribute(match.group(0), "href") if match else None
    if not href:
        raise ValueError(f"Missing canonical: {path.relative_to(ROOT)}")
    return route_from_url(href)


def alternate_route(path: Path, language: str) -> str:
    source = path.read_text(encoding="utf-8")
    for tag in re.findall(r"<link\b[^>]*>", source, re.I | re.S):
        if attribute(tag, "hreflang") == language:
            href = attribute(tag, "href")
            if href:
                return route_from_url(href)
    raise ValueError(f"Missing hreflang={language}: {path.relative_to(ROOT)}")


def collect_groups() -> list[dict]:
    groups = [
        {
            "name": "home",
            "routes": {"es": "/", "ca": "/ca/", "en": "/en/", "fr": "/fr/", "de": "/de/"},
            "sitemap": True,
        }
    ]
    pinned_es_routes = {group["routes"]["es"] for group in PUBLISHED_BLOG_ARTICLES}
    for es_page in sorted((ROOT / "es").glob("*.html")):
        if es_page.name == "index.html":
            continue  # This is a duplicate of the canonical Spanish homepage.
        en_route = alternate_route(es_page, "en")
        ca_route = alternate_route(es_page, "ca")
        es_route = canonical_route(es_page)
        if es_route in pinned_es_routes:
            continue
        slug = Path(en_route).name
        groups.append({
            "name": es_page.stem,
            "routes": {
                "es": es_route,
                "ca": ca_route,
                "en": en_route,
                "fr": f"/fr/{slug}",
                "de": f"/de/{slug}",
            },
            "sitemap": True,
        })
    groups.extend(PUBLISHED_BLOG_ARTICLES)
    groups.extend([
        {"name": "contact", "routes": {"es": "/contact.html", "fr": "/fr/contact.html", "de": "/de/contact.html"}, "sitemap": True},
        {"name": "feedback", "routes": {"es": "/feedback.html", "fr": "/fr/feedback.html", "de": "/de/feedback.html"}, "sitemap": False},
    ])
    seen = {}
    for group in groups:
        for language, route in group["routes"].items():
            if route in seen:
                raise ValueError(f"Route collision: {route} in {seen[route]} and {group['name']}")
            seen[route] = group["name"]
            if "presupuestos" in route.lower():
                raise ValueError("The quotes tool must stay outside the localized page set")
            if not file_for_route(route).is_file():
                raise ValueError(f"Missing {language} page for {group['name']}: {route}")
    for language in ("fr", "de"):
        actual = {
            f"/{language}/" if path.name == "index.html" else f"/{language}/{path.name}"
            for path in (ROOT / language).glob("*.html")
        }
        expected = {group["routes"][language] for group in groups}
        if actual != expected:
            missing = sorted(expected - actual)
            extra = sorted(actual - expected)
            raise ValueError(f"/{language}/ page inventory differs; missing={missing}, extra={extra}")
    return groups


def selector_links(group: dict, language: str) -> str:
    options = []
    for target_language, route in group["routes"].items():
        name = LANG_NAMES[target_language]
        selected = " selected" if target_language == language else ""
        options.append(
            f'<option value="{route}" lang="{target_language}" data-lang="{target_language}"{selected}>{name}</option>'
        )
    return (
        f'<select class="cbme-lang-select" data-language-select aria-label="{SELECTOR_LABELS[language]}">'
        + "\n          ".join(options)
        + "</select>"
    )


def update_selector(source: str, group: dict, language: str) -> str:
    home_match = re.search(
        r'(<div\b(?=[^>]*\bid=["\']language-selector["\'])[^>]*>)([\s\S]*?)(</div>)',
        source,
        re.I,
    )
    if home_match:
        opening = re.sub(
            r'\baria-label\s*=\s*(["\']).*?\1',
            f'aria-label="{SELECTOR_LABELS[language]}"',
            home_match.group(1),
            count=1,
            flags=re.I | re.S,
        )
        if opening == home_match.group(1) and not re.search(r"\baria-label=", opening, re.I):
            opening = opening[:-1] + f' aria-label="{SELECTOR_LABELS[language]}">'
        return source[:home_match.start()] + opening + selector_links(group, language) + home_match.group(3) + source[home_match.end():]

    nav_match = re.search(
        r'(<nav\b(?=[^>]*\bcbme-lang-switch\b)[^>]*>)([\s\S]*?)(</nav>)',
        source,
        re.I,
    )
    if nav_match:
        opening = re.sub(
            r'\baria-label\s*=\s*(["\']).*?\1',
            f'aria-label="{SELECTOR_LABELS[language]}"',
            nav_match.group(1),
            count=1,
            flags=re.I | re.S,
        )
        if opening == nav_match.group(1) and not re.search(r"\baria-label=", opening, re.I):
            opening = opening[:-1] + f' aria-label="{SELECTOR_LABELS[language]}">'
        return source[:nav_match.start()] + opening + selector_links(group, language) + nav_match.group(3) + source[nav_match.end():]

    selector = (
        f'<nav class="cbme-lang-switch mb-6 inline-flex items-center gap-1 rounded-xl border '
        f'border-slate-700 bg-slate-900/60 p-1 text-white" aria-label="{SELECTOR_LABELS[language]}">'
        f'{selector_links(group, language)}</nav>'
    )
    if group["name"] == "contact":
        marker = re.search(r"<main\b[^>]*>", source, re.I)
        if not marker:
            raise ValueError(f"Cannot place language selector on {language} contact page")
        wrapper = f'<div class="mx-auto max-w-7xl px-4 pt-24 sm:px-6 lg:px-8">{selector}</div>\n'
        return source[:marker.start()] + wrapper + source[marker.start():]
    if group["name"] == "feedback":
        marker = re.search(r"<section\b[^>]*>", source, re.I)
        if not marker:
            raise ValueError(f"Cannot place language selector on {language} feedback page")
        return source[:marker.end()] + selector + source[marker.end():]
    raise ValueError(f"Missing language selector: {language} {group['name']}")


def ensure_language_selector_script(source: str) -> str:
    script = '<script src="/assets/js/language-selector.js" defer></script>'
    if script in source:
        return source
    body = re.search(r"</body>", source, re.I)
    if not body:
        raise ValueError("Cannot install language selector behavior: missing </body>")
    return source[:body.start()] + f"    {script}\n" + source[body.start():]


def update_canonical_and_alternates(source: str, group: dict, language: str) -> str:
    route = group["routes"][language]
    canonical = f"{BASE_URL}{route}"
    source = re.sub(r"\s*<link\b(?=[^>]*\bhreflang\s*=)[^>]*>", "", source, flags=re.I | re.S)
    canonical_tag = f'<link rel="canonical" href="{canonical}" />'
    pattern = re.compile(r'<link\b(?=[^>]*\brel=["\']canonical["\'])[^>]*>', re.I | re.S)
    if pattern.search(source):
        source = pattern.sub(canonical_tag, source, count=1)
    else:
        source = re.sub(r"</head>", f"    {canonical_tag}\n  </head>", source, count=1, flags=re.I)
    alternates = [
        f'<link rel="alternate" hreflang="{alt_language}" href="{BASE_URL}{alt_route}" />'
        for alt_language, alt_route in group["routes"].items()
    ]
    alternates.append(f'<link rel="alternate" hreflang="x-default" href="{BASE_URL}{group["routes"]["es"]}" />')
    return source.replace(canonical_tag, canonical_tag + "\n    " + "\n    ".join(alternates), 1)


def update_html_language(source: str, language: str) -> str:
    match = re.search(r"<html\b[^>]*>", source, re.I | re.S)
    if not match:
        raise ValueError(f"Missing <html> tag for locale {language}")
    tag = match.group(0)
    lang = re.compile(r'\blang\s*=\s*(["\']).*?\1', re.I | re.S)
    if lang.search(tag):
        tag = lang.sub(f'lang="{language}"', tag, count=1)
    else:
        tag = tag[:-1] + f' lang="{language}">'
    return source[:match.start()] + tag + source[match.end():]


def set_meta_property(source: str, prop: str, value: str) -> str:
    pattern = re.compile(rf'<meta\b(?=[^>]*\bproperty=["\']{re.escape(prop)}["\'])[^>]*>', re.I | re.S)
    match = pattern.search(source)
    if match:
        tag = match.group(0)
        content = re.compile(r'\bcontent\s*=\s*(["\']).*?\1', re.I | re.S)
        if content.search(tag):
            tag = content.sub(f'content="{value}"', tag, count=1)
        else:
            tag = tag[:-1] + f' content="{value}" />'
        return source[:match.start()] + tag + source[match.end():]
    return re.sub(r"</head>", f'    <meta property="{prop}" content="{value}" />\n  </head>', source, count=1, flags=re.I)


def localized_jsonld(source: str, group: dict, language: str, canonical: str) -> str:
    script = re.compile(r'(<script\b(?=[^>]*type=["\']application/ld\+json["\'])[^>]*>)([\s\S]*?)(</script>)', re.I)

    def update(match: re.Match) -> str:
        try:
            data = json.loads(match.group(2))
        except json.JSONDecodeError:
            return match.group(0)
        changed = False
        group_languages = list(group["routes"])

        def walk(node):
            nonlocal changed
            if isinstance(node, dict):
                types = node.get("@type", [])
                if isinstance(types, str):
                    types = [types]
                if "WebSite" in types:
                    value = group_languages
                    if node.get("inLanguage") != value:
                        node["inLanguage"] = value
                        changed = True
                    if group["name"] == "home" and node.get("url") != canonical:
                        node["url"] = canonical
                        changed = True
                elif any(kind in types for kind in ("BlogPosting", "FAQPage", "ContactPage", "WebPage")):
                    if node.get("inLanguage") != language:
                        node["inLanguage"] = language
                        changed = True
                    if "BlogPosting" in types and node.get("mainEntityOfPage") != canonical:
                        node["mainEntityOfPage"] = canonical
                        changed = True
                for value in node.values():
                    walk(value)
            elif isinstance(node, list):
                for value in node:
                    walk(value)

        walk(data)
        if not changed:
            return match.group(0)
        return match.group(1) + json.dumps(data, ensure_ascii=False, indent=2) + match.group(3)

    return script.sub(update, source)


def plain_text(value: str) -> str:
    value = html.unescape(re.sub(r"<[^>]+>", " ", value))
    return re.sub(r"\s+", " ", value).strip()


def localized_seo_copy(source: str, english_source: str) -> str:
    h1_match = re.search(r"<h1\b[^>]*>([\s\S]*?)</h1>", source, re.I)
    if not h1_match:
        return source
    headline = plain_text(h1_match.group(1))
    after_h1 = source[h1_match.end():]
    intro_match = re.search(r"<p\b[^>]*>([\s\S]*?)</p>", after_h1, re.I)
    description = plain_text(intro_match.group(1)) if intro_match else headline
    if len(description) > 160:
        truncated = description[:157].rsplit(" ", 1)[0].rstrip(" ,;:")
        description = truncated + "…"

    def content(source_text: str, attribute_name: str, key: str) -> str | None:
        for tag in re.findall(r"<meta\b[^>]*>", source_text, re.I | re.S):
            if attribute(tag, attribute_name) == key:
                return attribute(tag, "content")
        return None

    def replace_content(source_text: str, attribute_name: str, key: str, value: str) -> str:
        pattern = re.compile(rf'<meta\b(?=[^>]*\b{re.escape(attribute_name)}=["\']{re.escape(key)}["\'])[^>]*>', re.I | re.S)

        def update(match: re.Match) -> str:
            tag = match.group(0)
            return re.sub(r'\bcontent\s*=\s*(["\']).*?\1', lambda item: f'content="{html.escape(value, quote=True)}"', tag, count=1, flags=re.I | re.S)

        return pattern.sub(update, source_text, count=1)

    target_title = re.search(r"<title\b([^>]*)>([\s\S]*?)</title>", source, re.I)
    english_title = re.search(r"<title\b[^>]*>([\s\S]*?)</title>", english_source, re.I)
    if target_title and english_title and plain_text(target_title.group(2)) == plain_text(english_title.group(1)):
        localized_title = f"{headline} | CBME"
        source = source[:target_title.start()] + f"<title{target_title.group(1)}>{html.escape(localized_title)}</title>" + source[target_title.end():]

    english_meta_description = content(english_source, "name", "description")
    for attribute_name, key, value in (
        ("name", "description", description),
        ("property", "og:title", headline),
        ("property", "og:description", description),
    ):
        if content(source, attribute_name, key) == content(english_source, attribute_name, key):
            source = replace_content(source, attribute_name, key, value)

    english_schema = []
    for script in re.findall(r'<script\b(?=[^>]*\btype=["\']application/ld\+json["\'])[^>]*>([\s\S]*?)</script>', english_source, re.I):
        try:
            english_schema.append(json.loads(script))
        except json.JSONDecodeError:
            continue
    source_meta_description = content(source, "name", "description") or description
    script_pattern = re.compile(r'(<script\b(?=[^>]*\btype=["\']application/ld\+json["\'])[^>]*>)([\s\S]*?)(</script>)', re.I)

    def update_schema(match: re.Match) -> str:
        try:
            data = json.loads(match.group(2))
        except json.JSONDecodeError:
            return match.group(0)
        changed = False

        def walk(node):
            nonlocal changed
            if isinstance(node, dict):
                kinds = node.get("@type", [])
                if isinstance(kinds, str):
                    kinds = [kinds]
                if "BlogPosting" in kinds:
                    if node.get("headline") in {
                        schema.get("headline")
                        for schema in english_schema
                        if isinstance(schema, dict) and isinstance(schema.get("headline"), str)
                    }:
                        node["headline"] = headline
                        changed = True
                    if node.get("description") in {
                        schema.get("description")
                        for schema in english_schema
                        if isinstance(schema, dict) and isinstance(schema.get("description"), str)
                    }:
                        node["description"] = source_meta_description
                        changed = True
                for value in node.values():
                    walk(value)
            elif isinstance(node, list):
                for value in node:
                    walk(value)

        walk(data)
        return match.group(1) + json.dumps(data, ensure_ascii=False, indent=2) + match.group(3) if changed else match.group(0)

    return script_pattern.sub(update_schema, source)


def localized_internal_links(source: str, language: str) -> str:
    prefix = f"/{language}/"

    def update(match: re.Match) -> str:
        quote, href = match.group(1), match.group(2)
        parsed = urlsplit(href)
        if parsed.netloc == "costabravamusicevents.com":
            route = route_from_url(href)
            suffix = ("?" + parsed.query if parsed.query else "") + ("#" + parsed.fragment if parsed.fragment else "")
            if route == "/":
                href = BASE_URL + prefix + suffix
            elif route.startswith("/en/"):
                href = BASE_URL + prefix + route[len("/en/"):] + suffix
            elif route == "/contact.html":
                href = BASE_URL + prefix + "contact.html" + suffix
            elif route == "/feedback.html":
                href = BASE_URL + prefix + "feedback.html" + suffix
        elif href == "/" or href.startswith("/#"):
            href = prefix + ("#" + href[2:] if href.startswith("/#") else "")
        elif href.startswith("/en/"):
            href = prefix + href[len("/en/"):]
        elif href.startswith("../en/"):
            href = f"../{language}/" + href[len("../en/"):]
        elif href in ("../", "../index.html") or href.startswith("../#"):
            suffix = href[len("../"):] if href.startswith("../") else ""
            suffix = "" if suffix == "index.html" else suffix
            href = prefix + suffix
        elif href in ("../contact.html", "/contact.html"):
            href = prefix + "contact.html"
        elif href == "../feedback.html":
            href = prefix + "feedback.html"
        return f'href={quote}{href}{quote}'

    def update_anchor(match: re.Match) -> str:
        return re.sub(r'\bhref\s*=\s*(["\'])(.*?)\1', update, match.group(0), count=1, flags=re.I | re.S)

    return re.sub(r"<a\b[^>]*>", update_anchor, source, flags=re.I | re.S)


def normalize_localized_markup(source: str) -> str:
    def normalize_url_attributes(match: re.Match) -> str:
        tag = match.group(0)
        for name in ("href", "src", "poster"):
            pattern = re.compile(rf'(\b{ name }\s*=\s*)(["\'])(.*?)\2', re.I | re.S)
            tag = pattern.sub(lambda item: item.group(1) + item.group(2) + re.sub(r"\s+", "", item.group(3)) + item.group(2), tag)
        return tag

    source = re.sub(r"<[^>]+>", normalize_url_attributes, source, flags=re.S)
    parts = re.split(r"(<[^>]+>)", source)
    source = "".join(
        part if part.startswith("<") else re.sub(r"\s+([.,;:!?])", r"\1", part)
        for part in parts
    )
    source = re.sub(r"</a>(?=[^\W\d_])", "</a> ", source, flags=re.I)
    source = re.sub(r"[ \t]+(?=\r?$)", "", source, flags=re.M)
    return source.rstrip() + "\n"


def sync_page(source: str, group: dict, language: str, english_source: str | None = None) -> str:
    canonical = BASE_URL + group["routes"][language]
    source = update_html_language(source, language)
    if language == "fr":
        source = source.replace('aria-label="Costa Brava Music Events, home"', 'aria-label="Costa Brava Music Events, accueil"')
    elif language == "de":
        source = source.replace('aria-label="Costa Brava Music Events, home"', 'aria-label="Costa Brava Music Events, Startseite"')
    source = update_canonical_and_alternates(source, group, language)
    source = set_meta_property(source, "og:url", canonical)
    source = set_meta_property(source, "og:locale", OG_LOCALES[language])
    source = re.sub(
        r'\s*<meta\b(?=[^>]*\bproperty=["\']og:locale:alternate["\'])[^>]*>',
        "",
        source,
        flags=re.I | re.S,
    )
    other_locales = [
        f'<meta property="og:locale:alternate" content="{OG_LOCALES[other]}" />'
        for other in group["routes"] if other != language
    ]
    if other_locales:
        og_locale = re.search(r'<meta\b(?=[^>]*\bproperty=["\']og:locale["\'])[^>]*>', source, re.I | re.S)
        if og_locale:
            source = source[:og_locale.end()] + "\n    " + "\n    ".join(other_locales) + source[og_locale.end():]
    source = localized_jsonld(source, group, language, canonical)
    if language in ("fr", "de") and english_source:
        source = localized_seo_copy(source, english_source)
    source = localized_internal_links(source, language) if language in ("fr", "de") else source
    source = update_selector(source, group, language)
    source = ensure_language_selector_script(source)
    return normalize_localized_markup(source) if language in ("fr", "de") else source


def visible_text_blocks(source: str) -> list[str]:
    source = re.sub(
        r'<nav\b(?=[^>]*\bcbme-lang-switch\b)[^>]*>[\s\S]*?</nav>',
        "",
        source,
        flags=re.I,
    )
    source = re.sub(
        r'<div\b(?=[^>]*\bid=["\']language-selector["\'])[^>]*>[\s\S]*?</div>',
        "",
        source,
        flags=re.I,
    )
    blocks = []
    for tag in ("title", "h1", "h2", "h3", "p", "li", "a", "button", "option", "label"):
        for value in re.findall(rf"<{tag}\b[^>]*>([\s\S]*?)</{tag}>", source, re.I):
            text = html.unescape(re.sub(r"<[^>]+>", " ", value))
            text = re.sub(r"\s+", " ", text).strip()
            if text and "@" not in text and text != "Costa Brava Music Events":
                blocks.append(text)
    return blocks


def metadata_texts(source: str) -> list[str]:
    values = []
    title = re.search(r"<title\b[^>]*>([\s\S]*?)</title>", source, re.I)
    if title:
        values.append(html.unescape(re.sub(r"<[^>]+>", " ", title.group(1))).strip())
    for tag in re.findall(r"<meta\b[^>]*>", source, re.I | re.S):
        if attribute(tag, "name") == "description" or attribute(tag, "property") in ("og:title", "og:description"):
            value = attribute(tag, "content")
            if value:
                values.append(html.unescape(value).strip())
    for script in re.findall(
        r'<script\b(?=[^>]*\btype=["\']application/ld\+json["\'])[^>]*>([\s\S]*?)</script>',
        source,
        re.I,
    ):
        try:
            data = json.loads(script)
        except json.JSONDecodeError:
            continue

        def walk(node):
            if isinstance(node, dict):
                for key in ("headline", "description"):
                    value = node.get(key)
                    if isinstance(value, str):
                        values.append(value.strip())
                for value in node.values():
                    walk(value)
            elif isinstance(node, list):
                for value in node:
                    walk(value)

        walk(data)
    return values


def translation_errors(source: str, english_source: str | None, language: str) -> list[str]:
    errors = []
    english_blocks = set(visible_text_blocks(english_source)) if english_source else set()
    for block in visible_text_blocks(source):
        if len(block) >= 12 and block in english_blocks and block.casefold() not in SHARED_PROPER_NAMES:
            errors.append("English source text remains")
            break
        tokens = re.findall(r"[a-z']+", block.lower())
        if len(tokens) < 10:
            continue
        english_hits = sum(token in ENGLISH_STOPWORDS for token in tokens)
        local_hits = sum(token in TARGET_STOPWORDS[language] for token in tokens)
        if english_hits >= 3 and english_hits / len(tokens) >= 0.18 and english_hits > local_hits * 1.5:
            errors.append("English sentence fragment remains")
            break

    translated_text = visible_text_blocks(source) + metadata_texts(source)
    if any(ENGLISH_DATE_PATTERN.search(value) for value in translated_text):
        errors.append("English date remains")
    language_selector = re.search(
        r'<nav\b(?=[^>]*\bcbme-lang-switch\b)[^>]*>[\s\S]*?</nav>',
        source,
        re.I,
    )
    aria_source = source[:language_selector.start()] + source[language_selector.end():] if language_selector else source
    aria_values = re.findall(r'\baria-label\s*=\s*(["\'])(.*?)\1', aria_source, re.I | re.S)
    english_aria_values = {
        value for _, value in re.findall(r'\baria-label\s*=\s*(["\'])(.*?)\1', english_source or "", re.I | re.S)
    }
    if any(len(value) > 12 and value in english_aria_values and "instagram" not in value.casefold() for _, value in aria_values):
        errors.append("English accessibility label remains")

    if english_source:
        original_metadata = set(metadata_texts(english_source))
        if any(len(value) > 24 and value in original_metadata for value in metadata_texts(source)):
            errors.append("English SEO metadata remains")
    return errors


def validate_page(source: str, group: dict, language: str, english_source: str | None = None) -> None:
    expected_route = group["routes"][language]
    expected_canonical = BASE_URL + expected_route
    relative = f"{language}/{Path(expected_route).name}" if expected_route.startswith(f"/{language}/") else expected_route
    errors = []

    html_tag = re.search(r"<html\b[^>]*>", source, re.I | re.S)
    if not html_tag or attribute(html_tag.group(0), "lang") != language:
        errors.append("html lang")
    title_match = re.search(r"<title\b[^>]*>([\s\S]*?)</title>", source, re.I)
    if not title_match or not re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", title_match.group(1))).strip():
        errors.append("title")
    description = re.search(r'<meta\b(?=[^>]*\bname=["\']description["\'])[^>]*>', source, re.I | re.S)
    if not description or not (attribute(description.group(0), "content") or "").strip():
        errors.append("meta description")
    if group.get("draft"):
        robots = re.search(r'<meta\b(?=[^>]*\bname=["\']robots["\'])[^>]*>', source, re.I | re.S)
        robots_directives = {
            directive.strip().casefold()
            for directive in (attribute(robots.group(0), "content") or "").split(",")
        } if robots else set()
        if "noindex" not in robots_directives:
            errors.append("draft must be noindex")
        if re.search(r'"datePublished"\s*:', source):
            errors.append("draft must not claim a publication date")
    if group.get("date_published"):
        robots = re.search(r'<meta\b(?=[^>]*\bname=["\']robots["\'])[^>]*>', source, re.I | re.S)
        robots_directives = {
            directive.strip().casefold()
            for directive in (attribute(robots.group(0), "content") or "").split(",")
        } if robots else set()
        if "noindex" in robots_directives or "index" not in robots_directives:
            errors.append("published article must be indexable")
        blog_postings = []
        for script in re.findall(
            r'<script\b(?=[^>]*\btype=["\']application/ld\+json["\'])[^>]*>([\s\S]*?)</script>',
            source,
            re.I,
        ):
            try:
                data = json.loads(script)
            except json.JSONDecodeError:
                continue
            if isinstance(data, dict) and data.get("@type") == "BlogPosting":
                blog_postings.append(data)
        if not any(
            posting.get("datePublished") == group["date_published"]
            and posting.get("dateModified") == group["date_modified"]
            for posting in blog_postings
        ):
            errors.append("BlogPosting dates do not match the publication record")
        visible_date = re.search(r'<time\b[^>]*\bdatetime=["\']([^"\']+)["\'][^>]*>', source, re.I)
        if not visible_date or visible_date.group(1) != group["date_published"]:
            errors.append("visible publication date does not match BlogPosting")
    if re.search(r"</a>(?=[^\W\d_])", source, re.I):
        errors.append("missing space after inline link")

    canonical = re.search(r'<link\b(?=[^>]*\brel=["\']canonical["\'])[^>]*>', source, re.I | re.S)
    if not canonical or attribute(canonical.group(0), "href") != expected_canonical:
        errors.append("canonical")
    actual_alternates = {}
    for tag in re.findall(r"<link\b[^>]*>", source, re.I | re.S):
        hreflang = attribute(tag, "hreflang")
        href = attribute(tag, "href")
        if hreflang and href:
            actual_alternates[hreflang] = href
    expected_alternates = {lang: BASE_URL + route for lang, route in group["routes"].items()}
    expected_alternates["x-default"] = BASE_URL + group["routes"]["es"]
    if actual_alternates != expected_alternates:
        errors.append("reciprocal hreflang map")

    og_url = re.search(r'<meta\b(?=[^>]*\bproperty=["\']og:url["\'])[^>]*>', source, re.I | re.S)
    if not og_url or attribute(og_url.group(0), "content") != expected_canonical:
        errors.append("og:url")
    og_locale = re.search(r'<meta\b(?=[^>]*\bproperty=["\']og:locale["\'])[^>]*>', source, re.I | re.S)
    if not og_locale or attribute(og_locale.group(0), "content") != OG_LOCALES[language]:
        errors.append("og:locale")

    for script in re.findall(
        r'<script\b(?=[^>]*\btype=["\']application/ld\+json["\'])[^>]*>([\s\S]*?)</script>',
        source,
        re.I,
    ):
        try:
            data = json.loads(script)
        except json.JSONDecodeError:
            errors.append("invalid JSON-LD")
            break

        postings = []

        def find_postings(node):
            if isinstance(node, dict):
                kinds = node.get("@type", [])
                if isinstance(kinds, str):
                    kinds = [kinds]
                if "BlogPosting" in kinds:
                    postings.append(node)
                for value in node.values():
                    find_postings(value)
            elif isinstance(node, list):
                for value in node:
                    find_postings(value)

        find_postings(data)
        if any(
            posting.get("inLanguage") != language
            or posting.get("mainEntityOfPage") != expected_canonical
            or not posting.get("headline")
            or not posting.get("description")
            for posting in postings
        ):
            errors.append("BlogPosting JSON-LD")
            break

    for tag in re.findall(r"<(?:link|script|img|source|video|audio|iframe)\b[^>]*>", source, re.I | re.S):
        value = attribute(tag, "href") or attribute(tag, "src") or attribute(tag, "poster")
        if not value or value.startswith(("data:", "blob:")):
            continue
        parsed = urlsplit(value)
        if parsed.netloc and parsed.netloc != "costabravamusicevents.com":
            continue
        resolved_path = parsed.path if parsed.scheme or parsed.path.startswith("/") else urlsplit(
            urljoin(BASE_URL + expected_route, value)
        ).path
        if not file_for_route(resolved_path).is_file():
            errors.append(f"missing local asset: {value}")
            break

    selector_pattern = (
        r'<div\b(?=[^>]*\bid=["\']language-selector["\'])[^>]*>[\s\S]*?</div>'
        if group["name"] == "home"
        else r'<nav\b(?=[^>]*\bcbme-lang-switch\b)[^>]*>[\s\S]*?</nav>'
    )
    selector = re.search(selector_pattern, source, re.I)
    if not selector:
        errors.append("language selector")
    else:
        selector_routes = {}
        selector_active = []
        if not re.search(r'<select\b(?=[^>]*\bdata-language-select\b)[^>]*>', selector.group(0), re.I | re.S):
            errors.append("language dropdown")
        if re.search(r"cbme-flag|🇪🇸|🇨🇦|🇬🇧|🇫🇷|🇩🇪", selector.group(0)):
            errors.append("language selector flags")
        for tag in re.findall(r"<option\b[^>]*>", selector.group(0), re.I | re.S):
            language_option = attribute(tag, "data-lang")
            route = attribute(tag, "value")
            if language_option and route:
                selector_routes[language_option] = route
                if re.search(r"\bselected(?:\s|=|>)", tag, re.I):
                    selector_active.append(language_option)
        if selector_routes != group["routes"]:
            errors.append("selector route map")
        if selector_active != [language]:
            errors.append("active selector language")
    if not any(
        attribute(tag, "src") == "/assets/js/language-selector.js"
        for tag in re.findall(r"<script\b[^>]*>", source, re.I | re.S)
    ):
        errors.append("language selector behavior")

    if language in ("fr", "de"):
        link_source = source
        if selector:
            link_source = source[:selector.start()] + source[selector.end():]
        for tag in re.findall(r"<a\b[^>]*>", link_source, re.I | re.S):
            href = attribute(tag, "href")
            if not href or href.startswith(("#", "mailto:", "tel:", "javascript:")):
                continue
            parsed = urlsplit(href)
            if parsed.netloc and parsed.netloc != "costabravamusicevents.com":
                continue
            route = parsed.path if parsed.scheme or parsed.path.startswith("/") else urlsplit(
                urljoin(BASE_URL + expected_route, href)
            ).path
            if not route:
                continue
            if any(route.startswith(f"/{other}/") for other in LANGS if other != language):
                errors.append(f"Cross-language internal link: {href}")
                break
            if route.startswith(f"/{language}/"):
                target = file_for_route(route)
                if not target.is_file():
                    errors.append(f"broken localized link: {href}")
                    break

    if errors:
        raise ValueError(f"Invalid localized page {relative}: {', '.join(errors)}")
    translation_problems = translation_errors(source, english_source, language) if language in ("fr", "de") else []
    if translation_problems:
        raise ValueError(f"Incomplete translation {relative}: {', '.join(translation_problems)}")


def sitemap_alternates(group: dict) -> list[str]:
    links = [
        f'<xhtml:link rel="alternate" hreflang="{language}" href="{BASE_URL}{route}" />'
        for language, route in group["routes"].items()
    ]
    links.append(f'<xhtml:link rel="alternate" hreflang="x-default" href="{BASE_URL}{group["routes"]["es"]}" />')
    return links


def update_sitemap(groups: list[dict], today: str) -> str:
    path = ROOT / "sitemap.xml"
    source = path.read_text(encoding="utf-8")
    blocks = re.findall(r"<url>[\s\S]*?</url>", source)
    by_loc = {}
    for block in blocks:
        match = re.search(r"<loc>(.*?)</loc>", block, re.S)
        if match:
            by_loc[match.group(1)] = block
    new_routes = []
    for group in groups:
        if not group["sitemap"]:
            continue
        base_loc = BASE_URL + group["routes"]["es"]
        allow_new_routes = group.get("allow_new_sitemap_routes", False)
        if base_loc not in by_loc and not allow_new_routes:
            raise ValueError(f"Sitemap is missing the source URL: {base_loc}")
        template = by_loc.get(base_loc) or next(iter(by_loc.values()), None)
        if template is None:
            raise ValueError("Cannot create a sitemap entry without an existing URL template")
        for language, route in group["routes"].items():
            loc = BASE_URL + route
            is_new = loc not in by_loc
            if is_new:
                if language not in ("fr", "de") and not allow_new_routes:
                    raise ValueError(f"Sitemap is missing an existing locale: {loc}")
                block = re.sub(r"<loc>.*?</loc>", f"<loc>{loc}</loc>", template, count=1, flags=re.S)
                block = re.sub(r"<lastmod>.*?</lastmod>", f"<lastmod>{today}</lastmod>", block, count=1, flags=re.S)
                by_loc[loc] = block
                new_routes.append(loc)
            block = by_loc[loc]
            old_links = re.findall(r"<xhtml:link\b[^>]*/>", block, re.I | re.S)
            expected_links = sitemap_alternates(group)
            block = re.sub(r"\s*<xhtml:link\b[^>]*/>", "", block, flags=re.I | re.S)
            if is_new or old_links != expected_links:
                block = re.sub(r"<lastmod>.*?</lastmod>", f"<lastmod>{today}</lastmod>", block, count=1, flags=re.S)
            tags = "\n    " + "\n    ".join(sitemap_alternates(group)) + "\n  "
            block = block.replace("</url>", tags + "</url>", 1)
            by_loc[loc] = block
    ordered = []
    for block in blocks:
        match = re.search(r"<loc>(.*?)</loc>", block, re.S)
        loc = match.group(1) if match else None
        ordered.append(by_loc.get(loc, block))
    ordered.extend(by_loc[loc] for loc in new_routes)
    first = source.find("<url>")
    last = source.rfind("</url>") + len("</url>")
    result = source[:first] + "\n".join(ordered) + source[last:]
    result = re.sub(r"(?m)^[ \t]+$", "", result)
    ET.fromstring(result)
    actual_routes = {
        match.group(1)
        for block in re.findall(r"<url>[\s\S]*?</url>", result)
        if (match := re.search(r"<loc>(.*?)</loc>", block, re.S))
    }
    expected_routes = {
        BASE_URL + route
        for group in groups if group["sitemap"]
        for route in group["routes"].values()
    }
    if actual_routes != expected_routes:
        missing = sorted(expected_routes - actual_routes)
        extra = sorted(actual_routes - expected_routes)
        raise ValueError(f"Sitemap route inventory differs; missing={missing}, extra={extra}")
    for group in groups:
        if not group["sitemap"]:
            continue
        for route in group["routes"].values():
            if "presupuestos" in route.lower() or BASE_URL + route not in result:
                raise ValueError(f"Unexpected or missing sitemap route: {route}")
    if "/fr/feedback.html" in result or "/de/feedback.html" in result:
        raise ValueError("Feedback survey must stay out of the indexable sitemap")
    if any(BASE_URL + route in result for group in groups if group.get("draft") for route in group["routes"].values()):
        raise ValueError("Scheduled blog drafts must stay out of the indexable sitemap")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Write synchronized pages and sitemap")
    args = parser.parse_args()
    try:
        groups = collect_groups()
        expected_files = {}
        for group in groups:
            for language, route in group["routes"].items():
                path = file_for_route(route)
                english_source = file_for_route(group["routes"]["en"]).read_text(encoding="utf-8") if language in ("fr", "de") and "en" in group["routes"] else None
                expected = sync_page(path.read_text(encoding="utf-8"), group, language, english_source)
                validate_page(expected, group, language, english_source)
                expected_files[path] = expected
        expected_files[ROOT / "sitemap.xml"] = update_sitemap(groups, date.today().isoformat())
    except (OSError, ValueError, ET.ParseError) as error:
        print(str(error), file=sys.stderr)
        return 1
    errors = []
    for path, expected in expected_files.items():
        current = path.read_text(encoding="utf-8")
        if current == expected:
            continue
        if args.write:
            path.write_text(expected, encoding="utf-8")
        else:
            errors.append(str(path.relative_to(ROOT)))
    if errors:
        print("Localized route files need synchronization: " + ", ".join(errors), file=sys.stderr)
        return 1
    print(f"Locale routes verified: {len(groups)} equivalent page groups across ES/CA/EN/FR/DE; sitemap includes published pages and excludes budgets and feedback.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
