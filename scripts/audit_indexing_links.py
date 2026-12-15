#!/usr/bin/env python3
"""Inventory static links to the URLs in the issue 99 coverage snapshot."""
import csv
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import urljoin, urlsplit
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://costabravamusicevents.com"
REPORT = ROOT / "docs/seo/issue-99-indexing-classification-2026-12-14.md"


class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.canonical = ""

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])
        if tag == "link" and "canonical" in attrs.get("rel", "").split():
            self.canonical = attrs.get("href", "")


def main():
    report = REPORT.read_text()
    sections = report.split("## URLs descubiertas sin rastreo", 1)[1].split("## Exclusiones intencionadas", 1)[0]
    targets = re.findall(r"^\| `([^`]+)` \| (CA|EN|ES|Común) \| ([^|]+?) \|", sections, re.M)
    if len(targets) != 51:
        raise ValueError(f"Expected 51 coverage rows, got {len(targets)}")
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    urls = [node.text for node in ET.parse(ROOT / "sitemap.xml").findall("s:url/s:loc", ns)]
    paths = [urlsplit(url).path for url in urls]
    links = {target: set() for target, _, _ in targets}
    canonicals = {}
    for source in paths:
        file = ROOT / (source.lstrip("/") + ("index.html" if source.endswith("/") else ""))
        parser = Links()
        parser.feed(file.read_text())
        canonicals[source] = parser.canonical
        for href in parser.links:
            url = urlsplit(urljoin(ORIGIN + source, href))
            if url.scheme != "https" or url.netloc != "costabravamusicevents.com" or url.query:
                continue
            if url.path in links and url.path != source:
                links[url.path].add(source)

    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(["url", "language", "type", "in_sitemap", "declared_canonical", "linking_sitemap_pages", "sources"])
    for target, language, kind in targets:
        sources = sorted(links[target])
        writer.writerow([target, language, kind, "yes" if target in paths else "no", canonicals.get(target, ""),
                         len(sources) if "?" not in target else "unknown", " | ".join(sources)])


if __name__ == "__main__":
    main()
