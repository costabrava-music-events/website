"""Small Firestore REST transaction adapter for the private CBME intake.

Authentication uses the explicitly selected local gcloud account. Tokens are held
only in memory. Firestore IAM authorizes this account independently of web rules.
"""
import datetime as dt
import json
import os
from pathlib import Path
import re
import subprocess
import time
import urllib.error
import urllib.request

PROJECT = "costa-brava-music-events-web"
DATABASE = "cbme-quotes"
ROOT = f"projects/{PROJECT}/databases/{DATABASE}/documents"


class StoreError(RuntimeError):
    pass


class Conflict(StoreError):
    pass


def timestamp(value):
    if not isinstance(value, dt.datetime) or value.tzinfo is None:
        raise ValueError("Se requiere una fecha con zona horaria")
    return value.astimezone(dt.timezone.utc).isoformat(timespec="microseconds").replace("+00:00", "Z")


def parse_timestamp(value):
    if not isinstance(value, str):
        raise ValueError("Fecha no válida")
    parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        raise ValueError("Se requiere una fecha con zona horaria")
    return parsed.astimezone(dt.timezone.utc)


def encode(value):
    if value is None:
        return {"nullValue": None}
    if isinstance(value, bool):
        return {"booleanValue": value}
    if isinstance(value, str):
        return {"stringValue": value}
    if isinstance(value, dt.datetime):
        return {"timestampValue": timestamp(value)}
    if isinstance(value, int):
        return {"integerValue": str(value)}
    if isinstance(value, float):
        return {"doubleValue": value}
    if isinstance(value, list):
        return {"arrayValue": {"values": [encode(item) for item in value]}}
    if isinstance(value, dict):
        return {"mapValue": {"fields": {key: encode(item) for key, item in value.items()}}}
    raise ValueError("Tipo de dato no admitido")


def decode(value):
    if "nullValue" in value:
        return None
    if "stringValue" in value:
        return value["stringValue"]
    if "timestampValue" in value:
        return parse_timestamp(value["timestampValue"])
    if "integerValue" in value:
        return int(value["integerValue"])
    if "doubleValue" in value:
        return float(value["doubleValue"])
    if "booleanValue" in value:
        return value["booleanValue"]
    if "arrayValue" in value:
        return [decode(item) for item in value["arrayValue"].get("values", [])]
    if "mapValue" in value:
        return {key: decode(item) for key, item in value["mapValue"].get("fields", {}).items()}
    # Preserve unsupported Firestore types when reading is unnecessary to the caller.
    return None


def fields(document):
    return {key: decode(value) for key, value in document.get("fields", {}).items()}


def gcloud_account():
    """Read an account name, never a credential, from private local configuration."""
    account = os.environ.get("CBME_GCLOUD_ACCOUNT", "").strip()
    if not account:
        folder = Path(os.environ.get("CBME_CLIENT_STATE_DIR") or
                      Path.home() / "Library/Application Support/CBME/client-directory")
        path = folder / "config.json"
        try:
            if folder.is_symlink() or path.is_symlink():
                raise StoreError("Configuración local no válida")
            info = path.stat()
            if info.st_uid != os.getuid() or info.st_mode & 0o077 or info.st_size > 4096:
                raise StoreError("La configuración local debe ser privada (0600)")
            account = json.loads(path.read_text()).get("gcloudAccount", "")
        except (OSError, ValueError, AttributeError) as error:
            raise StoreError("Configura CBME_GCLOUD_ACCOUNT o el archivo privado config.json") from error
    if not isinstance(account, str) or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", account):
        raise StoreError("La cuenta de gcloud no es válida")
    return account


class Firestore:
    def __init__(self):
        emulator = os.environ.get("FIRESTORE_EMULATOR_HOST", "")
        if emulator:
            if not re.fullmatch(r"(?:127\.0\.0\.1|localhost):[0-9]{1,5}", emulator):
                raise StoreError("El emulador debe usar un host de bucle local")
            self.root = "projects/demo-cbme/databases/(default)/documents"
            self.base = "http://" + emulator + "/v1/" + self.root
            self._token = "owner"
            return
        self.root = ROOT
        try:
            result = subprocess.run(
                ["gcloud", "auth", "print-access-token", "--account=" + gcloud_account()],
                capture_output=True, text=True, timeout=30, check=True,
            )
        except (OSError, subprocess.SubprocessError) as error:
            raise StoreError("No se pudo obtener acceso de la cuenta autorizada de gcloud") from error
        self._token = result.stdout.strip()
        if not self._token:
            raise StoreError("gcloud no devolvió credenciales")
        self.base = "https://firestore.googleapis.com/v1/" + self.root

    def request(self, suffix, payload=None):
        data = None if payload is None else json.dumps(payload).encode()
        request = urllib.request.Request(
            self.base + suffix, data=data,
            headers={"Authorization": "Bearer " + self._token, "Content-Type": "application/json"},
            method="GET" if data is None else "POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            # Never include response bodies, identifiers, or credentials in logs.
            try:
                status = json.loads(error.read()).get("error", {}).get("status", "")
            except (ValueError, AttributeError):
                status = ""
            if error.code == 409 or status in ("ABORTED", "FAILED_PRECONDITION", "ALREADY_EXISTS"):
                raise Conflict("La transacción cambió durante la operación") from error
            raise StoreError(f"Firestore devolvió HTTP {error.code} ({status or 'sin detalle'})") from error
        except (OSError, ValueError) as error:
            raise StoreError("No se pudo consultar Firestore") from error

    def transaction(self, operation, dry_run=False):
        for attempt in range(5):
            token = self.request(":beginTransaction", {"options": {"readWrite": {}}})["transaction"]
            transaction = Transaction(self, token)
            try:
                result = operation(transaction)
                if dry_run:
                    self.request(":rollback", {"transaction": token})
                else:
                    self.request(":commit", {"transaction": token, "writes": transaction.writes})
                return result
            except Conflict:
                try:
                    self.request(":rollback", {"transaction": token})
                except StoreError:
                    pass
                if attempt == 4:
                    raise
                time.sleep(0.1 * (attempt + 1))
            except Exception:
                try:
                    self.request(":rollback", {"transaction": token})
                except StoreError:
                    pass
                raise

    def list_documents(self, collection):
        token = ""
        while True:
            from urllib.parse import urlencode
            query = {"pageSize": 200}
            if token:
                query["pageToken"] = token
            response = self.request("/" + collection + "?" + urlencode(query))
            yield from response.get("documents", [])
            token = response.get("nextPageToken", "")
            if not token:
                return


class Transaction:
    def __init__(self, store, token):
        self.store = store
        self.token = token
        self.writes = []
        self._write_indexes = {}

    def get_many(self, paths):
        if not paths:
            return {}
        response = self.store.request(":batchGet", {
            "documents": [self.store.root + "/" + path for path in paths],
            "transaction": self.token,
        })
        result = {path: None for path in paths}
        for item in response:
            if "found" in item:
                doc = item["found"]
                result[doc["name"][len(self.store.root) + 1:]] = fields(doc)
        return result

    def get(self, path):
        return self.get_many([path])[path]

    def set(self, path, data, create=False, merge=False):
        encoded = {k: encode(v) for k, v in data.items()}
        if path in self._write_indexes:
            index = self._write_indexes[path]
            previous = self.writes[index]
            if not merge or create:
                raise StoreError("Escritura duplicada no válida")
            previous["update"]["fields"].update(encoded)
            if "updateMask" in previous:
                previous["updateMask"]["fieldPaths"] = list(previous["update"]["fields"])
            return
        write = {"update": {"name": self.store.root + "/" + path, "fields": encoded}}
        if create:
            write["currentDocument"] = {"exists": False}
        if merge:
            write["updateMask"] = {"fieldPaths": list(data)}
        self._write_indexes[path] = len(self.writes)
        self.writes.append(write)
