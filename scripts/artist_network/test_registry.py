import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import registry


class RegistryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / "private" / "registry.sqlite3"
        self.db = registry.connect(self.path)
        self.addCleanup(self.db.close)
        self.pitch = {
            "message_id": "m1", "thread_id": "t1", "decision": "pitch",
            "artist": {"email": "Artist@Example.test", "name": "Example",
                       "formats": ["guitar"], "area": "Girona", "pricing_notes": "To confirm",
                       "client_description": "Live guitar"},
        }

    def test_ingest_is_private_and_idempotent(self):
        registry.ingest(self.db, self.pitch)
        registry.ingest(self.db, self.pitch)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM artists").fetchone()[0], 1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM messages").fetchone()[0], 1)
        if os.name == "posix":
            self.assertEqual(self.path.stat().st_mode & 0o077, 0)
        registry.review(self.db, "artist@example.test", "approve")
        registry.ingest(self.db, self.pitch)
        self.assertEqual(self.db.execute("SELECT status FROM artists").fetchone()[0], "approved")

    def test_new_information_requires_review_again(self):
        registry.ingest(self.db, self.pitch)
        registry.review(self.db, "artist@example.test", "approve")
        registry.ingest(self.db, {"message_id": "m2", "thread_id": "t1", "decision": "pitch",
                                  "artist": {"email": "artist@example.test", "pricing_notes": "Changed"}})
        self.assertEqual(self.db.execute("SELECT status FROM artists").fetchone()[0], "pending_review")
        registry.ingest(self.db, self.pitch)
        self.assertEqual(self.db.execute("SELECT pricing_notes FROM artists").fetchone()[0], "Changed")

    def test_conflict_and_invalid_input_do_not_write(self):
        registry.ingest(self.db, self.pitch)
        with self.assertRaises(ValueError):
            registry.ingest(self.db, {"message_id": "m1", "thread_id": "other", "decision": "ignore"})
        with self.assertRaises(ValueError):
            registry.ingest(self.db, {"message_id": "m2", "thread_id": "t2", "decision": "pitch",
                                      "artist": {"email": "other@example.test", "name": "Other", "formats": 42}})
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM artists").fetchone()[0], 1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM messages").fetchone()[0], 1)

    def test_ignore_and_draft_metadata(self):
        record = {"message_id": "m3", "thread_id": "t3", "decision": "ignore", "reason": "Client request"}
        registry.ingest(self.db, record)
        registry.ingest(self.db, dict(record, draft_id="draft3"))
        row = self.db.execute("SELECT * FROM messages WHERE message_id='m3'").fetchone()
        self.assertEqual(row["draft_id"], "draft3")
        self.assertIsNone(row["email"])

    def test_offer_requires_explicit_complete_approval(self):
        registry.ingest(self.db, {"message_id": "m4", "thread_id": "t4", "decision": "pitch",
                                  "artist": {"email": "a@example.test", "name": "A"}})
        with self.assertRaises(ValueError):
            registry.review(self.db, "a@example.test", "approve")
        script = str(Path(registry.__file__).resolve())
        cmd = [sys.executable, script, "--db", str(self.path)]
        result = subprocess.run(cmd + ["offer", "a@example.test"], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        registry.ingest(self.db, self.pitch)
        registry.review(self.db, "artist@example.test", "approve")
        result = subprocess.run(cmd + ["offer", "artist@example.test"], capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(result.stdout), {"name": "Example", "description": "Live guitar", "price": ""})

    def test_manual_update_invalidates_approval(self):
        registry.ingest(self.db, self.pitch)
        registry.review(self.db, "artist@example.test", "approve")
        with self.db:
            registry.update_artist(self.db, "artist@example.test", {"client_price": "From 100"})
        self.assertEqual(self.db.execute("SELECT status FROM artists").fetchone()[0], "pending_review")

    def test_explicit_resolution_and_validation(self):
        record = {"message_id": "m5", "thread_id": "t5", "decision": "review"}
        registry.ingest(self.db, record)
        resolved = dict(self.pitch, message_id="m5", thread_id="t5")
        with self.assertRaises(ValueError):
            registry.ingest(self.db, resolved)
        invalid = dict(resolved, artist=dict(resolved["artist"], formats=[" "]))
        with self.assertRaises(ValueError):
            registry.ingest(self.db, invalid, resolve=True)
        self.assertEqual(self.db.execute("SELECT decision FROM messages WHERE message_id='m5'").fetchone()[0], "review")
        registry.ingest(self.db, resolved, resolve=True)
        with self.assertRaises(ValueError):
            registry.ingest(self.db, resolved, resolve=True)

    def test_existing_database_permissions_are_restricted(self):
        if os.name != "posix":
            self.skipTest("POSIX permissions required")
        self.path.chmod(0o644)
        other = registry.connect(self.path)
        other.close()
        self.assertEqual(self.path.stat().st_mode & 0o077, 0)

    def test_permission_requires_evidence(self):
        registry.ingest(self.db, self.pitch)
        with self.assertRaises(ValueError):
            registry.set_permission(self.db, "artist@example.test", "granted", " ")
        registry.set_permission(self.db, "artist@example.test", "granted", "Email confirmation")
        row = self.db.execute("SELECT publication FROM permissions").fetchone()
        self.assertEqual(row[0], "granted")

    def test_profile_requires_permission_and_separate_public_copy(self):
        registry.ingest(self.db, self.pitch)
        registry.review(self.db, "artist@example.test", "approve")
        registry.set_permission(self.db, "artist@example.test", "granted", "Confirmed by email")
        with self.assertRaises(ValueError):
            registry.profile_draft(self.db, "artist@example.test")
        with self.db:
            registry.update_artist(self.db, "artist@example.test", {"public_description": "Guitarra en directo."})
        registry.review(self.db, "artist@example.test", "approve")
        profile = registry.profile_draft(self.db, "artist@example.test")
        self.assertEqual(profile["slug"], "example")
        self.assertEqual(profile["body"], "Guitarra en directo.")
        registry.set_permission(self.db, "artist@example.test", "denied", "Withdrawn")
        with self.assertRaises(ValueError):
            registry.profile_draft(self.db, "artist@example.test")

    def test_export_is_private_and_never_overwrites_without_permission(self):
        registry.ingest(self.db, self.pitch)
        destination = Path(self.tmp.name) / "export.json"
        self.assertEqual(registry.export_file(self.db, destination)["count"], 1)
        self.assertEqual(json.loads(destination.read_text())["version"], 1)
        if os.name == "posix":
            self.assertEqual(destination.stat().st_mode & 0o077, 0)
        with self.assertRaises(ValueError):
            registry.export_file(self.db, destination)
        registry.export_file(self.db, destination, replace=True)
        with self.assertRaises(ValueError):
            registry.export_file(self.db, self.path, replace=True)

    def test_referrals_and_checkpoints_cli(self):
        registry.ingest(self.db, self.pitch)
        script = str(Path(registry.__file__).resolve())
        cmd = [sys.executable, script, "--db", str(self.path)]
        def run(*args, data=None):
            result = subprocess.run(cmd + list(args), input=json.dumps(data) if data else None,
                                    capture_output=True, text=True, check=True)
            return json.loads(result.stdout)
        first = run("referral", "add", "artist@example.test", "incoming", "gmail:t1", "received")
        second = run("referral", "add", "artist@example.test", "incoming", "gmail:t1", "received")
        self.assertEqual(first["id"], second["id"])
        run("referral", "stage", str(first["id"]), "won")
        self.assertEqual(run("referral", "list")[0]["stage"], "won")
        run("mark", "m1", data={"draft_id": "d1"})
        self.assertEqual(run("seen", "m1")["draft_id"], "d1")
        run("checkpoint", "100")
        self.assertEqual(run("checkpoint")["value"], 100)
        self.assertNotEqual(subprocess.run(cmd + ["checkpoint", "99"], capture_output=True).returncode, 0)


if __name__ == "__main__":
    unittest.main()
