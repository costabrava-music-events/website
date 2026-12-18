#!/usr/bin/env python3
"""Generate static contact copy and check the public contact forms."""
import argparse
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "content/contact-form.json"
OUTPUT = ROOT / "assets/js/contact-copy.js"
TEXT = re.compile(r'(<(?P<tag>span|option|summary|h[1-6]|p|button)\b[^>]*\bdata-i18n="(?P<key>[^"]+)"[^>]*>)([^<]*)(</(?P=tag)>)')
FORM = re.compile(r'<form\b[^>]*\bid="contact-form"[^>]*>', re.S)


class FormParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.active = False
        self.count = 0
        self.fields = []
        self.options = []
        self.labels = set()
        self.field_labels = []
        self.option_labels = []
        self.in_label = False
        self.current_label = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "form" and attrs.get("id") == "contact-form":
            self.active = True
            self.count += 1
        if not self.active:
            return
        if tag == "label":
            self.in_label = True
            self.current_label = None
        if self.in_label and attrs.get("data-i18n"):
            self.current_label = attrs["data-i18n"]
        if tag in ("input", "select", "textarea") and attrs.get("name"):
            self.fields.append((attrs["name"], attrs.get("type", "text") if tag == "input" else tag,
                                "required" in attrs))
            self.field_labels.append((attrs["name"], self.current_label))
        if tag == "option":
            self.options.append(attrs.get("value", ""))
            self.option_labels.append((attrs.get("value", ""), attrs.get("data-i18n")))
        if attrs.get("data-i18n"):
            self.labels.add(attrs["data-i18n"])

    def handle_endtag(self, tag):
        if tag == "label":
            self.in_label = False
            self.current_label = None
        if tag == "form":
            self.active = False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Update generated files and static copy")
    args = parser.parse_args()
    data = json.loads(SOURCE.read_text())
    generated = "/* Generated from content/contact-form.json. */\n" + \
        "globalThis.CBME_CONTACT_COPY = " + json.dumps(data["copy"], ensure_ascii=False, indent=2) + ";\n"
    errors = []

    def check_file(path, expected):
        current = path.read_text() if path.exists() else ""
        if current == expected:
            return
        if args.write:
            path.write_text(expected)
        else:
            errors.append(str(path.relative_to(ROOT)) + " differs from source")

    check_file(OUTPUT, generated)
    for form in data["forms"]:
        path = ROOT / form["path"]
        source = path.read_text()
        copy = data["copy"][form["locale"]]

        def replace_text(match):
            key = match["key"]
            return (match[1] + html.escape(copy[key], quote=False) + match[5]) if key in copy else match[0]

        def replace_form(match):
            tag = match[0]
            for key in ("sending", "success", "error"):
                tag, count = re.subn(r'data-form-' + key + r'="[^"]*"',
                                     lambda _: 'data-form-' + key + '="' + html.escape(copy[key], quote=True) + '"', tag)
                if count != 1:
                    errors.append(form["path"] + " missing status " + key)
            return tag

        expected = TEXT.sub(replace_text, FORM.sub(replace_form, source))
        check_file(path, expected)
        parsed = FormParser()
        parsed.feed(expected)
        fields = [(f["name"], f["type"], f["required"]) for f in data["fields"]]
        if parsed.count != 1 or parsed.fields != fields:
            errors.append(form["path"] + " field structure differs")
        if parsed.options != list(data["eventTypes"]):
            errors.append(form["path"] + " event options differ")
        if parsed.field_labels != [(f["name"], f["label"]) for f in data["fields"]]:
            errors.append(form["path"] + " field labels differ")
        if parsed.option_labels != list(data["eventTypes"].items()):
            errors.append(form["path"] + " event option labels differ")
        if not {f["label"] for f in data["fields"]}.issubset(parsed.labels):
            errors.append(form["path"] + " missing field labels")
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print("Contact content verified.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
