#!/usr/bin/env python3
"""Private CBME artist registry. Gmail actions are performed by the review workflow."""

import argparse
import json
import os
from pathlib import Path
import sqlite3
import sys
import time
import re
import unicodedata
import tempfile


DEFAULT_DB = Path.home() / "Library/Application Support/CBME/artist-network/registry.sqlite3"
FIELDS = ("name", "formats", "area", "links", "pricing_notes", "missing", "notes",
          "client_description", "client_price", "public_description")
LIST_FIELDS = {"formats", "links", "missing"}


def connect(path):
    os.umask(0o077)
    path = Path(path).expanduser()
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if path.is_symlink():
        raise ValueError("registry must not be a symbolic link")
    if path.exists():
        path.chmod(0o600)
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.executescript("""
        CREATE TABLE IF NOT EXISTS artists (
            email TEXT PRIMARY KEY, name TEXT NOT NULL,
            formats TEXT NOT NULL DEFAULT '[]', area TEXT NOT NULL DEFAULT '',
            links TEXT NOT NULL DEFAULT '[]', pricing_notes TEXT NOT NULL DEFAULT '',
            missing TEXT NOT NULL DEFAULT '[]', notes TEXT NOT NULL DEFAULT '',
            client_description TEXT NOT NULL DEFAULT '', client_price TEXT NOT NULL DEFAULT '',
            public_description TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'pending_review'
                CHECK(status IN ('pending_review', 'approved', 'declined')),
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS messages (
            message_id TEXT PRIMARY KEY, thread_id TEXT NOT NULL,
            email TEXT REFERENCES artists(email), decision TEXT NOT NULL
                CHECK(decision IN ('pitch', 'ignore', 'review')),
            reason TEXT NOT NULL DEFAULT '', draft_id TEXT, sent_id TEXT,
            recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CHECK(decision != 'pitch' OR email IS NOT NULL)
        );
        CREATE INDEX IF NOT EXISTS messages_thread ON messages(thread_id);
        CREATE TABLE IF NOT EXISTS checkpoints (
            name TEXT PRIMARY KEY, value INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS permissions (
            email TEXT PRIMARY KEY REFERENCES artists(email),
            publication TEXT NOT NULL CHECK(publication IN ('unknown', 'granted', 'denied')),
            evidence TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS referrals (
            id INTEGER PRIMARY KEY, email TEXT NOT NULL REFERENCES artists(email),
            direction TEXT NOT NULL CHECK(direction IN ('incoming', 'outgoing')),
            reference TEXT NOT NULL,
            stage TEXT NOT NULL CHECK(stage IN ('received', 'in_progress', 'won', 'lost')),
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(email, direction, reference)
        );
    """)
    if "public_description" not in {row["name"] for row in db.execute("PRAGMA table_info(artists)")}:
        db.execute("ALTER TABLE artists ADD COLUMN public_description TEXT NOT NULL DEFAULT ''")
    return db


def required_text(value, field):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field} must be a nonempty string")
    return value.strip()


def email_key(value):
    value = required_text(value, "email").lower()
    if value.count("@") != 1 or any(c.isspace() for c in value) or not all(value.split("@")):
        raise ValueError("invalid email")
    return value


def decode_artist(row):
    result = dict(row)
    for field in LIST_FIELDS:
        result[field] = json.loads(result[field])
    return result


def update_artist(db, email, artist):
    row = db.execute("SELECT * FROM artists WHERE email = ?", (email,)).fetchone()
    if not row:
        raise ValueError("artist not found")
    changes = {}
    for field in FIELDS:
        if field not in artist:
            continue
        value = artist[field]
        if field in LIST_FIELDS:
            if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
                raise ValueError(f"{field} must be a list of strings")
            if any(not v.strip() for v in value):
                raise ValueError(f"{field} cannot contain empty entries")
            value = json.dumps([v.strip() for v in value], ensure_ascii=False)
        elif not isinstance(value, str) or (field == "name" and not value.strip()):
            raise ValueError(f"invalid {field}")
        else:
            value = value.strip()
        if row[field] != value:
            changes[field] = value
    if changes:
        if row["status"] == "approved":
            changes["status"] = "pending_review"
        assignments = ", ".join(f"{key} = ?" for key in changes)
        db.execute(f"UPDATE artists SET {assignments}, updated_at = CURRENT_TIMESTAMP WHERE email = ?",
                   (*changes.values(), email))


def ingest(db, data, resolve=False):
    if not isinstance(data, dict):
        raise ValueError("input must be a JSON object")
    mid = required_text(data.get("message_id"), "message_id")
    tid = required_text(data.get("thread_id"), "thread_id")
    decision = data.get("decision")
    if decision not in ("pitch", "ignore", "review"):
        raise ValueError("decision must be pitch, ignore or review")
    artist = data.get("artist")
    if decision == "pitch" and not isinstance(artist, dict):
        raise ValueError("pitch requires artist")
    if artist is not None and (decision != "pitch" or not isinstance(artist, dict)):
        raise ValueError("only pitches may contain an artist")
    email = email_key(artist.get("email")) if artist else None
    for key in ("draft_id", "sent_id", "reason"):
        if data.get(key) is not None and not isinstance(data[key], str):
            raise ValueError(f"{key} must be a string")
    with db:
        old = db.execute("SELECT * FROM messages WHERE message_id = ?", (mid,)).fetchone()
        if resolve:
            if not old or old["thread_id"] != tid or old["decision"] != "review" or decision == "review":
                raise ValueError("resolve requires an existing review in the same thread and a final decision")
            db.execute("DELETE FROM messages WHERE message_id = ?", (mid,))
            old = None
        if old and (old["thread_id"], old["decision"], old["email"]) != (tid, decision, email):
            raise ValueError("message already recorded with a different classification")
        if artist and not old:
            row = db.execute("SELECT * FROM artists WHERE email = ?", (email,)).fetchone()
            name = required_text(artist.get("name"), "name") if not row else None
            if not row:
                db.execute("INSERT INTO artists(email, name) VALUES (?, ?)", (email, name))
            update_artist(db, email, artist)
        db.execute("""INSERT INTO messages(message_id, thread_id, email, decision, reason, draft_id, sent_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(message_id) DO UPDATE SET
              draft_id = COALESCE(excluded.draft_id, messages.draft_id),
              sent_id = COALESCE(excluded.sent_id, messages.sent_id)""",
                   (mid, tid, email, decision, data.get("reason") or "",
                    data.get("draft_id") or None, data.get("sent_id") or None))
    return {"message_id": mid, "email": email, "decision": decision}


def review(db, email, action):
    email = email_key(email)
    with db:
        row = db.execute("SELECT * FROM artists WHERE email = ?", (email,)).fetchone()
        if not row:
            raise ValueError("artist not found")
        artist = decode_artist(row)
        if action == "approve" and not all((artist["name"], artist["formats"], artist["area"],
                                              artist["pricing_notes"], artist["client_description"])):
            raise ValueError("approval requires name, formats, area, pricing_notes and client_description")
        status = {"approve": "approved", "decline": "declined", "reopen": "pending_review"}[action]
        db.execute("UPDATE artists SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE email = ?", (status, email))
    return {"email": email, "status": status}


def existing_artist(db, value):
    email = email_key(value)
    if not db.execute("SELECT 1 FROM artists WHERE email = ?", (email,)).fetchone():
        raise ValueError("artist not found")
    return email


def set_permission(db, email, publication, evidence):
    email = existing_artist(db, email)
    if publication != "unknown":
        evidence = required_text(evidence, "evidence")
    with db:
        db.execute("""INSERT INTO permissions(email, publication, evidence) VALUES (?, ?, ?)
            ON CONFLICT(email) DO UPDATE SET publication=excluded.publication,
            evidence=excluded.evidence, updated_at=CURRENT_TIMESTAMP""", (email, publication, evidence))
    return {"email": email, "publication": publication}


def profile_draft(db, email):
    email = existing_artist(db, email)
    row = db.execute("""SELECT a.* FROM artists a JOIN permissions p ON a.email = p.email
        WHERE a.email = ? AND a.status = 'approved' AND p.publication = 'granted'""", (email,)).fetchone()
    if not row or not row["public_description"].strip():
            raise ValueError("profile requires an approved artist, publication permission and public_description")
    name = row["name"]
    slug = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    slug = re.sub(r"[^a-z0-9]+", "-", slug).strip("-")
    if not slug:
        raise ValueError("artist name cannot produce a slug")
    description = row["public_description"]
    meta = description if len(description) <= 155 else description[:156].rsplit(" ", 1)[0].rstrip(".,;:") + "…"
    return {"slug": slug, "title": f"{name} | Costa Brava Music Events",
            "meta_description": meta, "body": description}


def export_file(db, destination, replace=False):
    destination = Path(destination).expanduser()
    destination.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if destination.is_symlink():
        raise ValueError("export destination must not be a symbolic link")
    database_path = db.execute("PRAGMA database_list").fetchone()[2]
    if database_path and destination.resolve() == Path(database_path).resolve():
        raise ValueError("export destination must differ from the database")
    if destination.exists() and not replace:
        raise ValueError("export destination exists; use --replace to replace the previous export")
    fields = ("email", "name", "formats", "area", "links", "pricing_notes", "missing",
              "notes", "status", "client_description", "client_price")
    artists = [{key: artist[key] for key in fields} for artist in
               map(decode_artist, db.execute("SELECT * FROM artists ORDER BY name"))]
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=destination.parent,
                                         delete=False) as handle:
            temporary = Path(handle.name)
            json.dump({"version": 1, "artists": artists}, handle, ensure_ascii=False, indent=2)
            handle.write("\n")
        if replace:
            os.replace(temporary, destination)
        else:
            os.link(temporary, destination)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()
    return {"path": str(destination), "count": len(artists)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", default=str(DEFAULT_DB))
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("ingest", help="Read one message record as JSON from stdin")
    commands.add_parser("resolve", help="Explicitly resolve a previously reviewed message from JSON stdin")
    commands.add_parser("list", help="List private artist records")
    commands.add_parser("catalog", help="Export approved artists for internal quoting")
    export = commands.add_parser("export-file", help="Write a private import file for the quote editor")
    export.add_argument("destination", nargs="?")
    export.add_argument("--replace", action="store_true", help="Replace the previous export explicitly")
    offer = commands.add_parser("offer", help="Prepare client-facing text for an approved artist")
    offer.add_argument("email")
    profile = commands.add_parser("profile-draft", help="Prepare an unpublished profile after permission")
    profile.add_argument("email")
    show = commands.add_parser("show")
    show.add_argument("email")
    update = commands.add_parser("update", help="Update artist fields from JSON on stdin")
    update.add_argument("email")
    seen = commands.add_parser("seen")
    seen.add_argument("message_id")
    mark = commands.add_parser("mark", help="Record a verified Gmail draft or sent message ID from JSON stdin")
    mark.add_argument("message_id")
    checkpoint = commands.add_parser("checkpoint", help="Read or advance the Gmail scan checkpoint")
    checkpoint.add_argument("value", type=int, nargs="?")
    permission = commands.add_parser("permission", help="Record a human-verified publication permission")
    permission.add_argument("email")
    permission.add_argument("publication", choices=("unknown", "granted", "denied"))
    permission.add_argument("--evidence", default="")
    referral = commands.add_parser("referral", help="Track referrals between CBME and artists")
    referrals = referral.add_subparsers(dest="action", required=True)
    referrals.add_parser("list")
    add = referrals.add_parser("add")
    add.add_argument("email")
    add.add_argument("direction", choices=("incoming", "outgoing"))
    add.add_argument("reference")
    add.add_argument("stage", choices=("received", "in_progress", "won", "lost"))
    stage = referrals.add_parser("stage")
    stage.add_argument("id", type=int)
    stage.add_argument("stage", choices=("received", "in_progress", "won", "lost"))
    rev = commands.add_parser("review", help="Explicit human review of an artist")
    rev.add_argument("email")
    rev.add_argument("action", choices=("approve", "decline", "reopen"))
    args = parser.parse_args()
    try:
        with connect(args.db) as db:
            if args.command in ("ingest", "resolve"):
                result = ingest(db, json.load(sys.stdin), resolve=args.command == "resolve")
            elif args.command == "list":
                result = [decode_artist(r) for r in db.execute("SELECT * FROM artists ORDER BY name")]
            elif args.command == "catalog":
                result = [{k: a[k] for k in ("name", "formats", "area", "links", "pricing_notes",
                                             "client_description", "client_price")}
                          for a in map(decode_artist, db.execute("SELECT * FROM artists WHERE status = 'approved' ORDER BY name"))]
            elif args.command == "export-file":
                destination = args.destination or str(Path(args.db).expanduser().parent / "catalog-import.json")
                result = export_file(db, destination, args.replace)
            elif args.command == "offer":
                row = db.execute("SELECT * FROM artists WHERE email = ? AND status = 'approved'",
                                 (email_key(args.email),)).fetchone()
                if not row:
                    raise ValueError("artist is not approved")
                result = {"name": row["name"], "description": row["client_description"],
                          "price": row["client_price"]}
            elif args.command == "profile-draft":
                result = profile_draft(db, args.email)
            elif args.command == "show":
                email = email_key(args.email)
                row = db.execute("SELECT * FROM artists WHERE email = ?", (email,)).fetchone()
                if not row:
                    raise ValueError("artist not found")
                result = decode_artist(row)
                result["messages"] = [dict(r) for r in db.execute(
                    "SELECT * FROM messages WHERE email = ? ORDER BY recorded_at, message_id", (email,))]
                permission_row = db.execute("SELECT * FROM permissions WHERE email = ?", (email,)).fetchone()
                result["permission"] = dict(permission_row) if permission_row else {"publication": "unknown"}
                result["referrals"] = [dict(r) for r in db.execute("SELECT * FROM referrals WHERE email = ?", (email,))]
            elif args.command == "seen":
                row = db.execute("SELECT * FROM messages WHERE message_id = ?", (args.message_id,)).fetchone()
                result = dict(row) if row else None
            elif args.command == "mark":
                fields = json.load(sys.stdin)
                if not isinstance(fields, dict) or not fields or set(fields) - {"draft_id", "sent_id"}:
                    raise ValueError("mark accepts draft_id and sent_id only")
                fields = {k: required_text(v, k) for k, v in fields.items()}
                if not db.execute("SELECT 1 FROM messages WHERE message_id = ?", (args.message_id,)).fetchone():
                    raise ValueError("message not found")
                assignments = ", ".join(f"{key} = ?" for key in fields)
                db.execute(f"UPDATE messages SET {assignments} WHERE message_id = ?", (*fields.values(), args.message_id))
                result = {"message_id": args.message_id, **fields}
            elif args.command == "checkpoint":
                row = db.execute("SELECT value FROM checkpoints WHERE name = 'gmail'").fetchone()
                if args.value is not None:
                    if args.value <= 0 or args.value > int(time.time()) + 60:
                        raise ValueError("invalid checkpoint timestamp")
                    if row and args.value < row["value"]:
                        raise ValueError("checkpoint cannot move backwards")
                    db.execute("INSERT OR REPLACE INTO checkpoints VALUES ('gmail', ?)", (args.value,))
                result = {"value": args.value if args.value is not None else (row["value"] if row else None)}
            elif args.command == "permission":
                result = set_permission(db, args.email, args.publication, args.evidence)
            elif args.command == "referral":
                if args.action == "list":
                    result = [dict(r) for r in db.execute("SELECT * FROM referrals ORDER BY id")]
                elif args.action == "add":
                    email = existing_artist(db, args.email)
                    reference = required_text(args.reference, "reference")
                    db.execute("""INSERT INTO referrals(email, direction, reference, stage) VALUES (?, ?, ?, ?)
                        ON CONFLICT(email, direction, reference) DO NOTHING""",
                               (email, args.direction, reference, args.stage))
                    row = db.execute("SELECT id, stage FROM referrals WHERE email = ? AND direction = ? AND reference = ?",
                                     (email, args.direction, reference)).fetchone()
                    result = dict(row)
                else:
                    cursor = db.execute("UPDATE referrals SET stage = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                                        (args.stage, args.id))
                    if not cursor.rowcount:
                        raise ValueError("referral not found")
                    result = {"id": args.id, "stage": args.stage}
            elif args.command == "update":
                email = email_key(args.email)
                fields = json.load(sys.stdin)
                if not isinstance(fields, dict) or not fields or set(fields) - set(FIELDS):
                    raise ValueError("update requires recognized artist fields")
                update_artist(db, email, fields)
                result = {"email": email, "updated": True}
            else:
                result = review(db, args.email, args.action)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (ValueError, sqlite3.Error, OSError) as exc:
        print(str(exc), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
