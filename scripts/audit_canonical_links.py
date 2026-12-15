#!/usr/bin/env python3
"""Reject legacy domain, language and index aliases in public sitemap links."""
from urllib.parse import parse_qs, urljoin, urlsplit
import xml.etree.ElementTree as ET

from audit_indexing_links import Links, ROOT


def main():
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    urls = [node.text for node in ET.parse(ROOT / "sitemap.xml").findall("s:url/s:loc", ns)]
    errors = []
    for source in urls:
        path = urlsplit(source).path
        file = ROOT / (path.lstrip("/") + ("index.html" if path.endswith("/") else ""))
        parser = Links()
        parser.feed(file.read_text())
        for href in parser.links:
            target = urlsplit(urljoin(source, href))
            if target.hostname not in ("costabravamusicevents.com", "www.costabravamusicevents.com"):
                continue
            if (target.scheme != "https" or target.hostname.startswith("www.") or "lang" in parse_qs(target.query)
                    or target.path.endswith("/index.html") or target.path == "/es/"):
                errors.append(f"{source}: {href}")
    if errors:
        print("\n".join(errors))
        return 1
    print(f"Canonical links verified across {len(urls)} sitemap pages.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
