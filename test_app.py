import os
import unittest
from unittest.mock import patch

import mongomock
from fastapi.testclient import TestClient

with patch.dict(os.environ, MONGODB_URI="", OWNER_PASSWORD=""):
    import main


class WorkspaceTest(unittest.TestCase):
    def test_workspace(self):
        db = mongomock.MongoClient().forma.workspaces
        db.insert_one(main.empty.copy())
        with patch.multiple(main, uri="mock", collection=db, password="test-secret!", create=True):
            api = TestClient(main.app)
            self.assertEqual(api.get("/").status_code, 401)
            api.auth = ("owner", "test-secret!")
            api.headers["X-Workspace"] = "forma"
            def post(key, version, **fields):
                return api.post("/api/"+key, json=dict(version=version, **fields))
            client = post("clients", 0, name="Studio", status="Active").json()["clients"][0]
            self.assertEqual(post("clients", 0, **client).status_code, 409)
            invoice = dict(name="001", client=client["id"], amount="123.45", issued="2026-01-01",
                           due="2026-02-01", status="Paid")
            self.assertEqual(post("invoices", 1, **invoice).status_code, 422)
            invoice["paid"] = "2026-01-10"
            saved = post("invoices", 1, **invoice).json()["invoices"][0]
            self.assertEqual(saved["amount"], 123.45)
            self.assertEqual(post("clients", 2, id=client["id"], delete=True).status_code, 409)
            self.assertEqual(post("invoices", 2, **invoice).status_code, 409)
            self.assertEqual(post("invoices", 2, id=saved["id"], delete=True).status_code, 200)
            self.assertEqual(post("clients", 3, id=client["id"], delete=True).json()["clients"], [])

