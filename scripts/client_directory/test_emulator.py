"""Opt-in integration test. Only runs against the loopback demo Firestore emulator."""
import datetime as dt
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest
import uuid

from directory import digest
from firestore_rest import Firestore


@unittest.skipUnless(os.environ.get("FIRESTORE_EMULATOR_HOST"), "Firestore emulator not configured")
class EmulatorTests(unittest.TestCase):
    def test_intake_review_and_quote_import(self):
        store = Firestore()
        suffix = uuid.uuid4().hex
        email = f"first-{suffix}@example.test"
        other_email = f"second-{suffix}@example.test"
        message = f"message-{suffix}"
        second = f"second-{suffix}"
        conflict = f"conflict-{suffix}"
        quote_id = f"quote-{suffix}"
        phone = "+" + str(int(suffix[:12], 16)).zfill(16)
        paths = []
        script = str(Path(__file__).with_name("intake.py"))

        def cli(command, data=None, *options):
            output = subprocess.run(
                [sys.executable, script, command, *options],
                input=json.dumps(data) if data is not None else None,
                capture_output=True, text=True, check=True,
                env=dict(os.environ, PYTHONDONTWRITEBYTECODE="1"),
            )
            return json.loads(output.stdout)

        def read(path):
            return store.transaction(lambda transaction: transaction.get(path), dry_run=True)

        def inquiry(message_id, address, number=""):
            return {"messageId": message_id, "receivedAt": "2026-12-01T10:00:00Z",
                    "name": "Synthetic client", "email": address, "phone": number, "language": "ca"}

        try:
            first = cli("ingest", inquiry(message, email))
            self.assertEqual(first["status"], "created")
            client_id = first["clientId"]
            paths.extend(["clientContacts/" + client_id, "clientIdentityKeys/" + digest("email:" + email)])
            for mid in (message, second, conflict):
                key = digest("gmail:" + mid)
                paths.extend(["clientMailIntake/" + key, "clientContacts/" + client_id + "/interactions/" + key])
            self.assertEqual(cli("ingest", inquiry(message, email))["status"], "already_processed")
            other = cli("ingest", inquiry(second, other_email, phone))
            other_id = other["clientId"]
            paths.extend(["clientContacts/" + other_id, "clientIdentityKeys/" + digest("email:" + other_email),
                          "clientIdentityKeys/" + digest("phone:" + phone),
                          "clientContacts/" + other_id + "/interactions/" + digest("gmail:" + second)])
            self.assertEqual(cli("ingest", inquiry(conflict, email, phone))["status"], "review")
            self.assertEqual(cli("resolve-review", {"messageId": conflict, "clientId": client_id})["status"], "linked")
            self.assertEqual(cli("resolve-review", {"messageId": conflict, "clientId": client_id})["status"], "already_processed")
            quote_path = "quotes/" + quote_id
            paths.extend([quote_path, quote_path + "/versions/3",
                          "clientContacts/" + client_id + "/interactions/" + digest("quote:" + quote_id + ":sent")])
            store.transaction(lambda tx: tx.set(quote_path, {
                "clientName": "Synthetic client", "clientEmail": email, "status": "sent",
                "version": 2, "createdBy": "synthetic", "payload": "{}",
                "updatedAt": dt.datetime(2026, 12, 1, tzinfo=dt.timezone.utc),
            }, create=True))
            self.assertEqual(cli("import-quotes", None, "--quote-id", quote_id)["counts"], {"planned": 1})
            self.assertNotIn("clientId", read(quote_path))
            self.assertEqual(cli("import-quotes", None, "--quote-id", quote_id, "--apply")["counts"], {"linked": 1})
            quote = read(quote_path)
            self.assertEqual(quote["clientIds"], [client_id])
            self.assertEqual(json.loads(quote["payload"])["clientIds"], [client_id])
            self.assertEqual(read(quote_path + "/versions/3")["version"], 3)
            self.assertEqual(cli("import-quotes", None, "--quote-id", quote_id, "--apply")["counts"], {"already_linked": 1})
        finally:
            if paths:
                store.request(":commit", {"writes": [{"delete": store.root + "/" + path} for path in set(paths)]})
