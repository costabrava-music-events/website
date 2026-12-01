#!/usr/bin/env python3
"""Dependency-free checks for the public multilingual SEO surface."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
import json
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]
BASE = "https://costabravamusicevents.com"
SERVICE_SLUGS = (
    "animacion-musical-coctel-ceremonia",
    "bandas-en-vivo-aniversarios-inauguraciones",
    "dj-bodas-costa-brava",
    "sonido-iluminacion-fiestas-mayores",
)
LOCALES = {"es": "Español", "ca": "Català", "en": "English"}
NAV_LABELS = {"es": "Cambiar idioma", "ca": "Canvia l’idioma", "en": "Change language"}


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.lang = ""
        self.robots = ""
        self.canonicals = []
        self.alternates = {}
        self.body_language_links = {}
        self.data_language_links = {}
        self.language_nav_labels = []
        self.ids = set()
        self.hrefs = []
        self.faq_entries = []
        self.json_blocks = []
        self._text_target = None
        self._text = []
        self._question = None
        self._in_script = False
        self._script = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            self.lang = attrs.get("lang", "")
        if tag == "meta" and attrs.get("name", "").lower() == "robots":
            self.robots = attrs.get("content", "").lower()
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "link" and attrs.get("rel", "").lower() == "canonical":
            self.canonicals.append(attrs.get("href", ""))
        if tag == "link" and attrs.get("rel", "").lower() == "alternate":
            code = attrs.get("hreflang")
            if code:
                self.alternates[code] = attrs.get("href", "")
        if tag == "nav" and "cbme-lang-switch" in attrs.get("class", "").split():
            self.language_nav_labels.append(attrs.get("aria-label", ""))
        if tag in ("a", "link") and attrs.get("href"):
            self.hrefs.append(attrs["href"])
        if tag == "a" and attrs.get("hreflang") in LOCALES:
            self.body_language_links.setdefault(attrs["hreflang"], []).append((
                attrs.get("href", ""), attrs.get("aria-current", ""),
                attrs.get("aria-label", ""), attrs.get("lang", ""),
            ))
        if tag == "a" and attrs.get("data-lang") in LOCALES:
            self.data_language_links.setdefault(attrs["data-lang"], []).append((
                attrs.get("href", ""), attrs.get("aria-current", ""),
                attrs.get("aria-label", ""), attrs.get("lang", ""),
            ))
        if tag == "h3":
            self._text_target = "h3"
            self._text = []
        elif tag == "p" and self._question:
            self._text_target = "faq-answer"
            self._text = []
        if tag == "script" and attrs.get("type", "").lower() == "application/ld+json":
            self._in_script = True
            self._script = []

    def handle_endtag(self, tag):
        if tag == "h3" and self._text_target == "h3":
            self._question = " ".join("".join(self._text).split())
            self._text_target = None
        elif tag == "p" and self._text_target == "faq-answer":
            answer = " ".join("".join(self._text).split())
            if self._question and answer:
                self.faq_entries.append((self._question, answer))
            self._question = None
            self._text_target = None
        if tag == "script" and self._in_script:
            self.json_blocks.append("".join(self._script))
            self._in_script = False

    def handle_data(self, data):
        if self._text_target:
            self._text.append(data)
        if self._in_script:
            self._script.append(data)


def fail(errors, message):
    errors.append(message)


def page_path_for_url(url, current=None):
    parsed = urlsplit(url)
    if parsed.netloc and parsed.netloc.lower() != "costabravamusicevents.com":
        return None
    if parsed.scheme and parsed.scheme not in {"http", "https"}:
        return None
    path = unquote(parsed.path)
    if not path and current:
        target = Path(current)
    elif path.startswith("/"):
        target = Path(path.lstrip("/"))
    elif current:
        target = Path(current).parent / path
    else:
        target = Path(path or ".")
    if target.is_dir():
        target /= "index.html"
    if not target.suffix and (target / "index.html").exists():
        target /= "index.html"
    return target.as_posix()


def expected_canonical(rel):
    if rel == "index.html":
        return BASE + "/"
    if rel.endswith("/index.html"):
        return BASE + "/" + rel[:-len("index.html")]
    return BASE + "/" + rel


def canonical_target(url, current, pages):
    parsed = urlsplit(url)
    if parsed.query or parsed.fragment:
        return None
    if not parsed.scheme and not parsed.netloc and current not in {"index.html", "ca/index.html", "en/index.html"}:
        return None
    target = page_path_for_url(url, current)
    if target not in pages or len(pages[target].canonicals) != 1:
        return None
    canonical = pages[target].canonicals[0]
    if parsed.scheme or parsed.netloc:
        if parsed.scheme != "https" or parsed.netloc.lower() != "costabravamusicevents.com" or url != canonical:
            return None
    return canonical


def main():
    errors = []
    files = sorted([
        *ROOT.glob("*.html"),
        *ROOT.joinpath("ca").glob("*.html"),
        *ROOT.joinpath("en").glob("*.html"),
        *ROOT.joinpath("es").glob("*.html"),
    ])
    pages = {}
    for path in files:
        rel = path.relative_to(ROOT).as_posix()
        page = Page()
        page.feed(path.read_text(encoding="utf-8"))
        pages[rel] = page
        for block in page.json_blocks:
            try:
                json.loads(block)
            except json.JSONDecodeError as exc:
                fail(errors, f"{rel}: invalid JSON-LD: {exc}")
        language = "ca" if rel.startswith("ca/") else "en" if rel.startswith("en/") else "es"
        if page.lang != language:
            fail(errors, f"{rel}: html lang is {page.lang!r}, expected {language!r}")
        if len(page.canonicals) != 1:
            fail(errors, f"{rel}: expected one canonical, found {len(page.canonicals)}")
        elif page.canonicals[0] != expected_canonical(rel):
            alias = rel == "es/index.html" and page.canonicals[0] == BASE + "/"
            if not alias:
                fail(errors, f"{rel}: canonical does not match its public URL")
        if rel == "es/index.html" and "noindex" not in page.robots:
            fail(errors, "es/index.html: alias should remain noindex")

    switched = 0
    content_switchers = 0
    for rel, page in pages.items():
        equivalents = {k: v for k, v in page.alternates.items() if k in LOCALES}
        homepage = rel in {"index.html", "ca/index.html", "en/index.html"}
        is_content_page = rel.startswith(("es/", "ca/", "en/")) and rel != "es/index.html"
        if (homepage or is_content_page) and set(equivalents) != set(LOCALES):
            fail(errors, f"{rel}: missing a complete hreflang set")
            continue
        if set(equivalents) != set(LOCALES):
            continue
        switched += 1
        visible = page.data_language_links if homepage else page.body_language_links
        if set(visible) != set(LOCALES):
            fail(errors, f"{rel}: missing visible language links")
            continue
        if not homepage:
            content_switchers += 1
            if page.language_nav_labels != [NAV_LABELS["ca" if rel.startswith("ca/") else "en" if rel.startswith("en/") else "es"]]:
                fail(errors, f"{rel}: language navigation is missing one correctly labelled nav")
        current = "ca" if rel.startswith("ca/") else "en" if rel.startswith("en/") else "es"
        for code, href in equivalents.items():
            if len(visible[code]) != 1:
                fail(errors, f"{rel}: expected one {code} language link, found {len(visible[code])}")
                continue
            actual, current_state, label, link_lang = visible[code][0]
            actual_path = page_path_for_url(actual, rel)
            expected_path = page_path_for_url(href, rel)
            actual_target = canonical_target(actual, rel, pages)
            expected_target = canonical_target(href, rel, pages)
            if actual_path != expected_path or actual_target is None or expected_target is None or actual_target != expected_target:
                fail(errors, f"{rel}: {code} link does not match hreflang target")
            if (current_state == "page") != (code == current):
                fail(errors, f"{rel}: incorrect aria-current on {code} link")
            if not label or label != LOCALES[code]:
                fail(errors, f"{rel}: {code} link has a missing or incorrect accessible name")
            if link_lang != code:
                fail(errors, f"{rel}: {code} link has incorrect lang")
            target = page_path_for_url(href)
            if target not in pages or pages[target].canonicals != [href]:
                fail(errors, f"{rel}: {code} hreflang target is missing or not canonical")
            elif pages[target].alternates.get(current) != page.canonicals[0]:
                fail(errors, f"{rel}: hreflang to {code} is not reciprocal")

    expected_content_switchers = sum(
        rel.startswith(("es/", "ca/", "en/"))
        and rel not in {"es/index.html", "ca/index.html", "en/index.html"}
        for rel in pages
    )
    if content_switchers != expected_content_switchers or switched != expected_content_switchers + 3:
        fail(errors, "translated pages are missing a complete hreflang set or visible language selector")

    for rel, page in pages.items():
        for href in page.hrefs:
            target = page_path_for_url(href, rel)
            if target is None:
                continue
            if target not in pages and not (ROOT / target).exists():
                fail(errors, f"{rel}: missing local target {href}")
            fragment = urlsplit(href).fragment
            if fragment and target in pages and fragment not in pages[target].ids:
                fail(errors, f"{rel}: missing fragment {href}")

    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    sitemap = ET.parse(ROOT / "sitemap.xml")
    entries = sitemap.findall(".//s:url", ns)
    if not entries:
        fail(errors, "sitemap.xml: no URL entries")
    sitemap_urls = set()
    for entry in entries:
        url = entry.findtext("s:loc", default="", namespaces=ns)
        parsed = urlsplit(url)
        if parsed.scheme != "https" or parsed.netloc.lower() != "costabravamusicevents.com" or parsed.query or parsed.fragment:
            fail(errors, f"sitemap.xml: invalid public URL {url}")
        if url in sitemap_urls:
            fail(errors, f"sitemap.xml: duplicate URL {url}")
        sitemap_urls.add(url)
        target = page_path_for_url(url)
        if target not in pages:
            fail(errors, f"sitemap.xml: missing local page for {url}")
        elif pages[target].canonicals != [url] or "noindex" in pages[target].robots:
            fail(errors, f"sitemap.xml: URL is not an indexable canonical: {url}")
        if "/presupuestos/" in url:
            fail(errors, f"sitemap.xml: private URL included: {url}")

    for locale in ("es", "ca", "en"):
        for slug in SERVICE_SLUGS:
            canonical = pages[f"{locale}/{slug}.html"].canonicals[0]
            if canonical not in sitemap_urls:
                fail(errors, f"sitemap.xml: missing changed service URL {canonical}")

    robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
    if f"Sitemap: {BASE}/sitemap.xml" not in robots:
        fail(errors, "robots.txt does not declare sitemap.xml")
    if "Disallow: /presupuestos/" not in robots:
        fail(errors, "robots.txt does not disallow /presupuestos/")

    for locale in ("es", "ca", "en"):
        for slug in SERVICE_SLUGS:
            rel = f"{locale}/{slug}.html"
            page = pages[rel]
            faq_nodes = []
            for block in page.json_blocks:
                obj = json.loads(block)
                nodes = obj.get("@graph", []) if isinstance(obj, dict) else []
                nodes += [obj] if isinstance(obj, dict) else []
                faq_nodes.extend(node for node in nodes if node.get("@type") == "FAQPage")
            if len(faq_nodes) != 1:
                fail(errors, f"{rel}: expected one FAQPage schema")
                continue
            visible_entries = set(page.faq_entries)
            schema_entries = {
                (item.get("name", ""), item.get("acceptedAnswer", {}).get("text", ""))
                for item in faq_nodes[0].get("mainEntity", [])
            }
            if not schema_entries or schema_entries != visible_entries:
                fail(errors, f"{rel}: FAQ schema does not exactly match visible questions and answers")

    print(f"Checked {len(pages)} HTML pages, {content_switchers} translated-page selectors, {len(entries)} sitemap URLs and {len(SERVICE_SLUGS) * 3} service pages.")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print("SEO language navigation, canonical/hreflang, links, JSON-LD, sitemap and robots checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
