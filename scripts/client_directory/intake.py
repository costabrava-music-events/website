#!/usr/bin/env python3
"""Private CBME client intake.

  echo '{"messageId":"...","receivedAt":"2026-01-01T10:00:00Z",...}' | python3 intake.py ingest
  python3 intake.py checkpoint
  echo '{"timestamp": 1767225600}' | python3 intake.py advance
  python3 intake.py import-quotes           # read-only preview
  python3 intake.py import-quotes --apply   # explicit, transactional import

The caller classifies Gmail messages before ingestion. Never pass full mail
bodies, tokens or passwords. Checkpoint only after processing all pages.
"""
import argparse
import collections
import fcntl
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import time

from directory import ingest, import_quote, resolve_review
from firestore_rest import Firestore, StoreError, fields, timestamp


def state_directory():
    override = os.environ.get("CBME_CLIENT_STATE_DIR")
    path = Path(override) if override else Path.home() / "Library/Application Support/CBME/client-directory"
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    if path.is_symlink():
        raise StoreError("Directorio de estado no válido")
    info = path.stat()
    if info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise StoreError("El directorio de estado debe ser privado y pertenecer al usuario")
    return path


def checkpoint():
    path = state_directory() / "checkpoint.json"
    if not path.exists():
        return {"timestamp": None}
    if path.is_symlink():
        raise StoreError("Punto de control no válido")
    data = json.loads(path.read_text())
    value = data.get("timestamp")
    if type(value) is not int or value < 0:
        raise StoreError("Punto de control no válido")
    return {"timestamp": value}


def advance(data):
    value = data.get("timestamp") if isinstance(data, dict) else None
    if type(value) is not int or value < 0 or value > int(time.time()) + 300:
        raise ValueError("Punto de control no válido")
    folder = state_directory()
    lock = folder / "checkpoint.lock"
    flags = os.O_CREAT | os.O_RDWR | getattr(os, "O_NOFOLLOW", 0)
    fd = os.open(lock, flags, 0o600)
    with os.fdopen(fd, "r+") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        old = checkpoint()["timestamp"]
        if old is not None and value < old:
            raise ValueError("El punto de control no puede retroceder")
        tmp_fd, temporary = tempfile.mkstemp(prefix=".checkpoint-", dir=folder)
        try:
            with os.fdopen(tmp_fd, "w") as out:
                json.dump({"timestamp": value}, out)
                out.flush()
                os.fsync(out.fileno())
            os.replace(temporary, folder / "checkpoint.json")
        finally:
            if os.path.exists(temporary):
                os.unlink(temporary)
    return {"timestamp": value}


def main():
    parser = argparse.ArgumentParser(description="Directorio privado de clientes CBME")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("ingest", help="Procesa una consulta clasificada por stdin")
    review = sub.add_parser("list-reviews", help="Lista consultas privadas pendientes de revisión")
    review.add_argument("--limit", type=int, default=50)
    sub.add_parser("resolve-review", help="Vincula una consulta revisada a una ficha existente desde stdin")
    sub.add_parser("checkpoint", help="Lee el punto de control local")
    sub.add_parser("advance", help="Avanza el punto de control tras completar todas las páginas")
    imp = sub.add_parser("import-quotes", help="Previsualiza la importación del histórico")
    imp.add_argument("--apply", action="store_true", help="Guarda enlaces y nuevas versiones")
    imp.add_argument("--quote-id", help="Limita la operación a un presupuesto")
    args = parser.parse_args()
    try:
        if args.command == "checkpoint":
            result = checkpoint()
        elif args.command == "advance":
            result = advance(json.load(sys.stdin))
        elif args.command == "ingest":
            data = json.load(sys.stdin)
            result = ingest(Firestore(), data)
        elif args.command == "resolve-review":
            data = json.load(sys.stdin)
            result = resolve_review(Firestore(), data)
        elif args.command == "list-reviews":
            if not 1 <= args.limit <= 200:
                raise ValueError("Límite no válido")
            result = {"reviews": []}
            for document in Firestore().list_documents("clientMailIntake"):
                entry = fields(document)
                if entry.get("status") != "review":
                    continue
                if entry.get("receivedAt"):
                    entry["receivedAt"] = timestamp(entry["receivedAt"])
                if entry.get("updatedAt"):
                    entry["updatedAt"] = timestamp(entry["updatedAt"])
                result["reviews"].append(entry)
                if len(result["reviews"]) >= args.limit:
                    break
        else:
            if args.quote_id and not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", args.quote_id):
                raise ValueError("Identificador de presupuesto no válido")
            store = Firestore()
            ids = ([args.quote_id] if args.quote_id else
                   (document["name"].rsplit("/", 1)[-1] for document in store.list_documents("quotes")))
            counts = collections.Counter()
            review_ids = []
            for quote_id in ids:
                status = import_quote(store, quote_id, dry_run=not args.apply)
                counts[status] += 1
                if status in ("review", "missing"):
                    review_ids.append(quote_id)
            result = {"mode": "apply" if args.apply else "dry_run", "counts": dict(counts),
                      "reviewQuoteIds": review_ids}
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except (ValueError, KeyError, TypeError, OSError, StoreError) as error:
        # Error messages are controlled above. JSON parsing errors can include
        # input excerpts on some Python versions, so do not echo them.
        message = str(error) if isinstance(error, StoreError) else "Entrada o estado no válido"
        print(json.dumps({"error": message}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
