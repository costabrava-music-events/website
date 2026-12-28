"""Private client identity resolution shared by Gmail intake and quote imports.

Contacts are never matched by name. Email and phone keys are SHA-256 of their
normalized, prefixed values. Conflicting identities are queued for review.
Automatic imports never grant marketing permission or overwrite contact details.
"""
import datetime as dt
import hashlib
import json
import re

from firestore_rest import parse_timestamp

EMAIL = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
LANGUAGES = {"es", "ca", "en", "unknown"}
STAGES = {"inquiry": 0, "closed": 1, "quoted": 2, "customer": 3}


def digest(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def clean_text(value, limit):
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ValueError("Se esperaba texto")
    value = value.strip()
    if len(value) > limit or any(ord(char) < 32 for char in value):
        raise ValueError("Texto no válido")
    return value


def normalize_email(value):
    email = clean_text(value, 254).lower()
    if email and not EMAIL.fullmatch(email):
        raise ValueError("Correo no válido")
    return email


def normalize_phone(value):
    raw = clean_text(value, 40)
    if not raw:
        return ""
    if not re.fullmatch(r"[+0-9 ()/.-]+", raw) or "+" in raw[1:]:
        raise ValueError("Teléfono no válido")
    digits = re.sub(r"[^0-9]", "", raw)
    normalized = ("+" if raw.startswith("+") else "") + digits
    if not 6 <= len(normalized) <= 40:
        raise ValueError("Teléfono no válido")
    return normalized


def identity(input_data):
    name = clean_text(input_data.get("name", ""), 200)
    email = normalize_email(input_data.get("email", ""))
    phone = normalize_phone(input_data.get("phone", ""))
    language = input_data.get("language") or "unknown"
    if language not in LANGUAGES:
        raise ValueError("Idioma no válido")
    return {"name": name, "email": email, "phone": phone, "language": language}


def identity_keys(person):
    return [digest(prefix + person[field]) for prefix, field in
            (("email:", "email"), ("phone:", "phone")) if person[field]]


def resolve(transaction, person, source, stage, now):
    """Read identity keys and contact before queuing any writes.

    A shared phone or mismatched identities must be resolved by a person.
    Only missing identity values can be added to an existing contact.
    """
    keys = identity_keys(person)
    if not keys:
        return {"status": "review", "clientId": "", "reason": "missing_identity"}
    key_docs = transaction.get_many(["clientIdentityKeys/" + key for key in keys])
    ids = {doc.get("clientId") for doc in key_docs.values() if doc}
    if len(ids) > 1 or any(not isinstance(i, str) or not re.fullmatch(r"[a-f0-9]{64}", i) for i in ids):
        return {"status": "review", "clientId": "", "reason": "identity_conflict"}
    client_id = next(iter(ids)) if ids else keys[0]
    path = "clientContacts/" + client_id
    current = transaction.get(path)
    if ids and not current:
        return {"status": "review", "clientId": "", "reason": "missing_contact"}
    if not ids and current:
        # A detached index or collision needs review; never replace the contact.
        return {"status": "review", "clientId": "", "reason": "missing_index"}
    if current:
        if current.get("marketingStatus") == "opt_in" and person["email"] and not current.get("email"):
            return {"status": "review", "clientId": "", "reason": "marketing_identity_review"}
        for field in ("email", "phone"):
            if person[field] and current.get(field) and person[field] != current[field]:
                return {"status": "review", "clientId": "", "reason": "identity_conflict"}
        changes = {}
        for field in ("email", "phone"):
            if person[field] and not current.get(field):
                changes[field] = person[field]
        if current.get("stage") != "closed" and stage != "inquiry" and STAGES[stage] > STAGES.get(current.get("stage"), 0):
            changes["stage"] = stage
        # Do not replace names, notes, languages or marketing preferences.
        for key in keys:
            if key_docs["clientIdentityKeys/" + key] is None:
                transaction.set("clientIdentityKeys/" + key, {"clientId": client_id}, create=True)
        if changes:
            transaction.set(path, {**changes, "updatedAt": now}, merge=True)
        return {"status": "linked", "clientId": client_id, "reason": "matched_identity"}
    contact = {
        **person, "stage": stage, "tags": [], "notes": "", "source": source,
        "createdAt": now, "updatedAt": now, "lastInteractionAt": None,
        "marketingStatus": "unknown", "marketingEvidence": "", "marketingUpdatedAt": None,
    }
    transaction.set(path, contact, create=True)
    for key in keys:
        transaction.set("clientIdentityKeys/" + key, {"clientId": client_id}, create=True)
    return {"status": "created", "clientId": client_id, "reason": "new_identity"}


def ingest(store, data):
    if not isinstance(data, dict):
        raise ValueError("Se esperaba una consulta")
    message_id = clean_text(data.get("messageId"), 128)
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", message_id):
        raise ValueError("Identificador de Gmail no válido")
    received = parse_timestamp(data.get("receivedAt"))
    person = identity(data)
    key = digest("gmail:" + message_id)
    intake_path = "clientMailIntake/" + key

    def operation(transaction):
        existing = transaction.get(intake_path)
        if existing:
            return {"status": "already_processed", "clientId": existing.get("clientId", "")}
        now = dt.datetime.now(dt.timezone.utc)
        result = resolve(transaction, person, "email", "inquiry", now)
        client_id = result["clientId"]
        if client_id:
            contact_path = "clientContacts/" + client_id
            interaction = contact_path + "/interactions/" + key
            # The intake document makes this operation idempotent.
            transaction.set(interaction, {"kind": "email", "reference": message_id,
                                          "occurredAt": received}, create=True)
            # Update only the timestamp, without changing preferences or identity.
            # Resolve has already read the contact, so a new read is still safe.
            contact = transaction.get(contact_path) if result["status"] == "linked" else None
            previous = contact.get("lastInteractionAt") if contact else None
            if previous is None or received > previous:
                transaction.set(contact_path, {"lastInteractionAt": received, "updatedAt": now}, merge=True)
        transaction.set(intake_path, {
            "messageId": message_id, "status": result["status"], "clientId": client_id,
            "receivedAt": received, "updatedAt": now, "reason": result["reason"], **person,
        }, create=True)
        return {"status": result["status"], "clientId": client_id}

    return store.transaction(operation)


def import_quote(store, quote_id, dry_run=True):
    """Link one legacy quote and append an immutable snapshot in one transaction."""
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", quote_id):
        raise ValueError("Identificador de presupuesto no válido")
    quote_path = "quotes/" + quote_id

    def operation(transaction):
        quote = transaction.get(quote_path)
        if not quote:
            return "missing"
        if quote.get("clientId"):
            return "already_linked"
        if quote.get("clientIds"):
            return "review"
        try:
            payload = json.loads(quote.get("payload", ""))
            version = quote.get("version")
            if (not isinstance(payload, dict) or payload.get("clientId") or payload.get("clientIds") or
                    type(version) is not int or not 1 <= version < 10000):
                return "review"
            email = normalize_email(quote.get("clientEmail", ""))
            payload_email = normalize_email(payload.get("clientEmail", ""))
            if email and payload_email and email != payload_email:
                return "review"
            person = identity({"name": quote.get("clientName") or payload.get("clientName", ""),
                               "email": email or payload_email, "phone": payload.get("clientPhone", ""),
                               "language": "unknown"})
        except (ValueError, TypeError):
            return "review"
        if not identity_keys(person):
            return "review"
        next_version = str(version + 1)
        version_path = quote_path + "/versions/" + next_version
        if transaction.get(version_path):
            return "review"
        status = {"accepted": "customer", "sent": "quoted"}.get(
            quote.get("status"), "inquiry")
        occurred = quote.get("updatedAt")
        if status != "inquiry" and (not isinstance(occurred, dt.datetime) or occurred.tzinfo is None):
            return "review"
        now = dt.datetime.now(dt.timezone.utc)
        result = resolve(transaction, person, "import", status, now)
        if not result["clientId"]:
            return "review"
        client_id = result["clientId"]
        payload["clientId"] = client_id
        payload["clientIds"] = [client_id]
        snapshot = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        transaction.set(quote_path, {"clientId": client_id, "clientIds": [client_id], "version": version + 1,
                                    "payload": snapshot, "updatedAt": now}, merge=True)
        transaction.set(version_path, {"version": version + 1, "payload": snapshot,
                                       "savedBy": "client-directory-import", "savedAt": now}, create=True)
        if quote.get("status") in ("sent", "accepted"):
            interaction = "clientContacts/" + client_id + "/interactions/" + digest("quote:" + quote_id + ":" + quote["status"])
            # A legacy quote may have been linked and then manually unlinked.
            if not transaction.get(interaction):
                transaction.set(interaction, {"kind": "quote", "reference": quote_id,
                                              "occurredAt": occurred}, create=True)
            contact_path = "clientContacts/" + client_id
            contact = transaction.get(contact_path) if result["status"] == "linked" else None
            previous = contact.get("lastInteractionAt") if contact else None
            if previous is None or occurred > previous:
                transaction.set(contact_path, {"lastInteractionAt": occurred, "updatedAt": now}, merge=True)
        return "planned" if dry_run else "linked"

    return store.transaction(operation, dry_run=dry_run)


def resolve_review(store, data):
    """Manually link a reviewed message to an existing contact, without merging it."""
    if not isinstance(data, dict):
        raise ValueError("Se esperaba una revisión")
    message_id = clean_text(data.get("messageId"), 128)
    client_id = clean_text(data.get("clientId"), 64)
    if not re.fullmatch(r"[a-zA-Z0-9_-]+", message_id) or not re.fullmatch(r"[a-f0-9]{64}", client_id):
        raise ValueError("Identificadores no válidos")
    key = digest("gmail:" + message_id)
    intake_path = "clientMailIntake/" + key
    contact_path = "clientContacts/" + client_id
    interaction_path = contact_path + "/interactions/" + key

    def operation(transaction):
        docs = transaction.get_many([intake_path, contact_path, interaction_path])
        intake, contact = docs[intake_path], docs[contact_path]
        if not intake or intake.get("messageId") != message_id or not contact:
            return {"status": "missing"}
        if intake.get("status") != "review":
            return {"status": "already_processed", "clientId": intake.get("clientId", "")}
        received = intake.get("receivedAt")
        if not isinstance(received, dt.datetime):
            raise ValueError("Fecha de consulta no válida")
        now = dt.datetime.now(dt.timezone.utc)
        if not docs[interaction_path]:
            transaction.set(interaction_path, {"kind": "email", "reference": message_id,
                                               "occurredAt": received}, create=True)
        if not contact.get("lastInteractionAt") or received > contact["lastInteractionAt"]:
            transaction.set(contact_path, {"lastInteractionAt": received, "updatedAt": now}, merge=True)
        transaction.set(intake_path, {"status": "linked", "clientId": client_id,
                                      "reason": "manually_linked", "updatedAt": now}, merge=True)
        return {"status": "linked", "clientId": client_id}

    return store.transaction(operation)
