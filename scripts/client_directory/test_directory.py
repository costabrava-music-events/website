"""Offline behavior tests. All identities and quotes are synthetic."""
import copy
import datetime as dt
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from directory import digest, identity, identity_keys, import_quote, ingest, normalize_phone, resolve_review
from firestore_rest import Transaction, decode, encode, parse_timestamp


class MemoryTransaction:
    def __init__(self, documents):
        self.documents = copy.deepcopy(documents)

    def get_many(self, paths):
        return {path: copy.deepcopy(self.documents.get(path)) for path in paths}

    def get(self, path):
        return self.get_many([path])[path]

    def set(self, path, data, create=False, merge=False):
        if create and path in self.documents:
            raise AssertionError("Documento duplicado: " + path)
        if merge:
            self.documents.setdefault(path, {}).update(copy.deepcopy(data))
        else:
            self.documents[path] = copy.deepcopy(data)


class MemoryStore:
    def __init__(self, documents=None):
        self.documents = documents or {}

    def transaction(self, operation, dry_run=False):
        transaction = MemoryTransaction(self.documents)
        result = operation(transaction)
        if not dry_run:
            self.documents = transaction.documents
        return result


def inquiry(message="abc123", email=" Test@Example.test ", phone="", **changes):
    return {"messageId": message, "receivedAt": "2026-12-01T10:00:00Z",
            "name": "Example Person", "email": email, "phone": phone,
            "language": "ca", **changes}


class DirectoryTests(unittest.TestCase):
    def setUp(self):
        self.store = MemoryStore()

    def test_normalization_and_hashes_match_contract(self):
        person = identity(inquiry(phone="+34 600 123 456"))
        self.assertEqual(person["email"], "test@example.test")
        self.assertEqual(person["phone"], "+34600123456")
        self.assertEqual(identity_keys(person), [digest("email:test@example.test"), digest("phone:+34600123456")])

    def test_shared_phone_cases(self):
        cases = Path(__file__).resolve().parents[2] / "presupuestos/client-identity-cases.json"
        for case in json.loads(cases.read_text()):
            with self.subTest(case=case):
                try:
                    result = normalize_phone(case["input"]) or None
                except ValueError:
                    result = None
                self.assertEqual(result, case["expected"])

    def test_closed_contact_requires_manual_reopening(self):
        result = ingest(self.store, inquiry())
        contact = self.store.documents["clientContacts/" + result["clientId"]]
        contact["stage"] = "closed"
        self.store.documents["quotes/closed"] = self.quote("sent")
        self.assertEqual(import_quote(self.store, "closed", dry_run=False), "linked")
        self.assertEqual(self.store.documents["clientContacts/" + result["clientId"]]["stage"], "closed")

    def test_ingest_is_idempotent_and_does_not_grant_marketing(self):
        first = ingest(self.store, inquiry())
        second = ingest(self.store, inquiry())
        self.assertEqual(first["status"], "created")
        self.assertEqual(second, {"status": "already_processed", "clientId": first["clientId"]})
        contact = self.store.documents["clientContacts/" + first["clientId"]]
        self.assertEqual(contact["marketingStatus"], "unknown")
        self.assertEqual(contact["marketingEvidence"], "")
        self.assertIsNone(contact["marketingUpdatedAt"])
        self.assertEqual(contact["source"], "email")
        self.assertIn("clientContacts/" + first["clientId"] + "/interactions/" + digest("gmail:abc123"), self.store.documents)

    def test_existing_contact_is_not_overwritten_or_downgraded(self):
        first = ingest(self.store, inquiry())
        contact = self.store.documents["clientContacts/" + first["clientId"]]
        contact.update(name="Reviewed name", stage="customer", marketingStatus="opt_out",
                       marketingEvidence="requested unsubscribe",
                       marketingUpdatedAt=dt.datetime(2026, 12, 2, tzinfo=dt.timezone.utc))
        result = ingest(self.store, inquiry("def456", name="New display name", language="en",
                                           receivedAt="2026-11-30T10:00:00Z"))
        contact = self.store.documents["clientContacts/" + first["clientId"]]
        self.assertEqual(result["status"], "linked")
        self.assertEqual(contact["name"], "Reviewed name")
        self.assertEqual(contact["language"], "ca")
        self.assertEqual(contact["stage"], "customer")
        self.assertEqual(contact["marketingStatus"], "opt_out")
        self.assertEqual(contact["lastInteractionAt"], parse_timestamp("2026-12-01T10:00:00Z"))

    def test_conflicting_email_and_phone_go_to_review(self):
        one = ingest(self.store, inquiry("one", "one@example.test", "+34 600 111 111"))
        two = ingest(self.store, inquiry("two", "two@example.test", "+34 600 222 222"))
        result = ingest(self.store, inquiry("three", "one@example.test", "+34 600 222 222"))
        self.assertNotEqual(one["clientId"], two["clientId"])
        self.assertEqual(result, {"status": "review", "clientId": ""})
        intake = self.store.documents["clientMailIntake/" + digest("gmail:three")]
        self.assertEqual(intake["reason"], "identity_conflict")
        self.assertEqual(ingest(self.store, inquiry("three"))["status"], "already_processed")

    def test_missing_identity_is_queued_and_phone_only_can_gain_email(self):
        review = ingest(self.store, inquiry("none", email=""))
        self.assertEqual(review["status"], "review")
        first = ingest(self.store, inquiry("phone", email="", phone="+34600123456"))
        linked = ingest(self.store, inquiry("both", email="new@example.test", phone="+34600123456"))
        self.assertEqual(first["clientId"], linked["clientId"])
        self.assertEqual(linked["status"], "linked")
        self.assertEqual(self.store.documents["clientContacts/" + first["clientId"]]["email"], "new@example.test")

    def test_new_email_never_inherits_marketing_permission(self):
        result = ingest(self.store, inquiry("phone", email="", phone="+34600123456"))
        contact = self.store.documents["clientContacts/" + result["clientId"]]
        contact.update(marketingStatus="opt_in", marketingEvidence="legacy proof")
        result = ingest(self.store, inquiry("email", email="new@example.test", phone="+34600123456"))
        self.assertEqual(result["status"], "review")
        self.assertEqual(contact["email"], "")
        self.assertNotIn("clientIdentityKeys/" + digest("email:new@example.test"), self.store.documents)
        self.assertEqual(self.store.documents["clientMailIntake/" + digest("gmail:email")]["reason"],
                         "marketing_identity_review")

    def test_manual_review_links_without_changing_identity_or_permissions(self):
        target = ingest(self.store, inquiry("target", "target@example.test", "+34600111111"))
        ingest(self.store, inquiry("other", "other@example.test", "+34600222222"))
        review = ingest(self.store, inquiry("conflict", "target@example.test", "+34600222222"))
        self.assertEqual(review["status"], "review")
        original = copy.deepcopy(self.store.documents["clientContacts/" + target["clientId"]])
        command = {"messageId": "conflict", "clientId": target["clientId"]}
        self.assertEqual(resolve_review(self.store, command)["status"], "linked")
        contact = self.store.documents["clientContacts/" + target["clientId"]]
        for field in ("name", "email", "phone", "marketingStatus", "marketingEvidence", "stage"):
            self.assertEqual(contact[field], original[field])
        intake = self.store.documents["clientMailIntake/" + digest("gmail:conflict")]
        self.assertEqual(intake["reason"], "manually_linked")
        self.assertEqual(intake["clientId"], target["clientId"])
        after = copy.deepcopy(self.store.documents)
        self.assertEqual(resolve_review(self.store, command)["status"], "already_processed")
        self.assertEqual(self.store.documents, after)

    def test_manual_review_requires_existing_contact_and_pending_review(self):
        ingest(self.store, inquiry("missing", email=""))
        self.assertEqual(resolve_review(self.store, {
            "messageId": "missing", "clientId": "f" * 64
        })["status"], "missing")
        with self.assertRaises(ValueError):
            resolve_review(self.store, {"messageId": "missing", "clientId": "invalid"})

    def test_invalid_input_writes_nothing(self):
        for item in (inquiry("bad/id"), inquiry(email="not-an-email"),
                     inquiry(phone="call me"), inquiry(language="fr"),
                     inquiry(receivedAt="2026-12-01T10:00:00")):
            with self.assertRaises(ValueError):
                ingest(self.store, item)
        self.assertEqual(self.store.documents, {})

    def quote(self, status="sent", **changes):
        return {"clientName": "Example Client", "clientEmail": "client@example.test",
                "status": status, "version": 2, "createdBy": "original-user",
                "updatedAt": parse_timestamp("2026-09-10T10:00:00Z"),
                "payload": json.dumps({"clientName": "Example Client", "quoteId": "quote1"}), **changes}

    def test_import_dry_run_apply_and_repeated_run(self):
        self.store.documents["quotes/quote1"] = self.quote()
        before = copy.deepcopy(self.store.documents)
        self.assertEqual(import_quote(self.store, "quote1"), "planned")
        self.assertEqual(self.store.documents, before)
        self.assertEqual(import_quote(self.store, "quote1", dry_run=False), "linked")
        quote = self.store.documents["quotes/quote1"]
        self.assertEqual(quote["version"], 3)
        self.assertEqual(quote["createdBy"], "original-user")
        self.assertEqual(json.loads(quote["payload"])["clientId"], quote["clientId"])
        self.assertEqual(quote["clientIds"], [quote["clientId"]])
        self.assertEqual(json.loads(quote["payload"])["clientIds"], quote["clientIds"])
        version = self.store.documents["quotes/quote1/versions/3"]
        self.assertEqual(version["payload"], quote["payload"])
        self.assertEqual(version["savedBy"], "client-directory-import")
        contact = self.store.documents["clientContacts/" + quote["clientId"]]
        self.assertEqual(contact["stage"], "quoted")
        self.assertEqual(contact["marketingStatus"], "unknown")
        self.assertEqual(contact["lastInteractionAt"], parse_timestamp("2026-09-10T10:00:00Z"))
        after = copy.deepcopy(self.store.documents)
        self.assertEqual(import_quote(self.store, "quote1", dry_run=False), "already_linked")
        self.assertEqual(self.store.documents, after)

    def test_import_preserves_draft_and_reviews_invalid_or_version_conflict(self):
        self.store.documents["quotes/draft"] = self.quote("draft")
        self.assertEqual(import_quote(self.store, "draft", dry_run=False), "linked")
        contact = self.store.documents["clientContacts/" + self.store.documents["quotes/draft"]["clientId"]]
        self.assertEqual(contact["stage"], "inquiry")
        self.assertIsNone(contact["lastInteractionAt"])
        self.store.documents["quotes/bad"] = self.quote(payload="not-json")
        self.store.documents["quotes/conflict"] = self.quote()
        self.store.documents["quotes/conflict/versions/3"] = {"version": 3}
        self.store.documents["quotes/noemail"] = self.quote(clientEmail="")
        self.store.documents["quotes/multiple"] = self.quote(clientIds=["a" * 64])
        self.store.documents["quotes/payload-linked"] = self.quote(payload=json.dumps({"clientId": "a" * 64}))
        self.assertEqual(import_quote(self.store, "bad", dry_run=False), "review")
        self.assertEqual(import_quote(self.store, "conflict", dry_run=False), "review")
        self.assertEqual(import_quote(self.store, "noemail", dry_run=False), "review")
        self.assertEqual(import_quote(self.store, "multiple", dry_run=False), "review")
        self.assertEqual(import_quote(self.store, "payload-linked", dry_run=False), "review")
        self.assertEqual(import_quote(self.store, "missing"), "missing")

    def test_multiple_quotes_share_contact_and_do_not_downgrade(self):
        self.store.documents["quotes/one"] = self.quote("accepted")
        self.store.documents["quotes/two"] = self.quote("sent")
        import_quote(self.store, "one", dry_run=False)
        import_quote(self.store, "two", dry_run=False)
        one, two = self.store.documents["quotes/one"], self.store.documents["quotes/two"]
        self.assertEqual(one["clientId"], two["clientId"])
        self.assertEqual(self.store.documents["clientContacts/" + one["clientId"]]["stage"], "customer")

    def test_import_uses_only_recorded_phone_and_rejects_ambiguous_history(self):
        self.store.documents["quotes/phone"] = self.quote(payload=json.dumps({"clientPhone": "+34 600 123 456"}))
        self.assertEqual(import_quote(self.store, "phone", dry_run=False), "linked")
        quote = self.store.documents["quotes/phone"]
        self.assertEqual(self.store.documents["clientContacts/" + quote["clientId"]]["phone"], "+34600123456")
        self.store.documents["quotes/mismatch"] = self.quote(payload=json.dumps({"clientEmail": "other@example.test"}))
        self.store.documents["quotes/no-time"] = self.quote(updatedAt=None)
        self.assertEqual(import_quote(self.store, "mismatch", dry_run=False), "review")
        self.assertEqual(import_quote(self.store, "no-time", dry_run=False), "review")

    def test_codec_and_merged_write(self):
        now = parse_timestamp("2026-12-01T10:00:00Z")
        data = {"text": "a", "empty": None, "tags": ["x"], "at": now, "number": 2}
        self.assertEqual(decode(encode(data)), data)
        class Stub:
            root = "projects/demo-cbme/databases/(default)/documents"
        tx = Transaction(Stub(), "token")
        tx.set("clientContacts/id", {"name": "Example"}, create=True)
        tx.set("clientContacts/id", {"lastInteractionAt": now}, merge=True)
        self.assertEqual(len(tx.writes), 1)
        self.assertNotIn("updateMask", tx.writes[0])
        self.assertEqual(tx.writes[0]["currentDocument"], {"exists": False})

    def test_emulator_rejects_non_loopback(self):
        from firestore_rest import Firestore, StoreError
        with patch.dict(os.environ, {"FIRESTORE_EMULATOR_HOST": "example.test:8080"}):
            with self.assertRaises(StoreError):
                Firestore()
        with patch.dict(os.environ, {"FIRESTORE_EMULATOR_HOST": "127.0.0.1:8080"}):
            self.assertIn("demo-cbme", Firestore().root)

    def test_gcloud_account_config_is_private_and_environment_overrides(self):
        from firestore_rest import StoreError, gcloud_account
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {
            "CBME_CLIENT_STATE_DIR": folder, "CBME_GCLOUD_ACCOUNT": ""
        }):
            path = Path(folder) / "config.json"
            with self.assertRaises(StoreError):
                gcloud_account()
            path.write_text(json.dumps({"gcloudAccount": "test@example.test"}))
            path.chmod(0o644)
            with self.assertRaises(StoreError):
                gcloud_account()
            path.chmod(0o600)
            self.assertEqual(gcloud_account(), "test@example.test")
            os.environ["CBME_GCLOUD_ACCOUNT"] = "override@example.test"
            self.assertEqual(gcloud_account(), "override@example.test")
            os.environ["CBME_GCLOUD_ACCOUNT"] = "not an account"
            with self.assertRaises(StoreError):
                gcloud_account()

    def test_checkpoint_private_monotonic_and_atomic(self):
        import intake
        with tempfile.TemporaryDirectory() as folder, patch.dict(os.environ, {"CBME_CLIENT_STATE_DIR": folder}):
            self.assertEqual(intake.checkpoint(), {"timestamp": None})
            intake.advance({"timestamp": 100})
            self.assertEqual(intake.checkpoint(), {"timestamp": 100})
            self.assertEqual((Path(folder) / "checkpoint.json").stat().st_mode & 0o777, 0o600)
            with self.assertRaises(ValueError):
                intake.advance({"timestamp": 99})
            self.assertEqual(intake.checkpoint(), {"timestamp": 100})


if __name__ == "__main__":
    unittest.main()
