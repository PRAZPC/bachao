import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from api import sms
from core.auth import create_access_token
from core.config import settings
from core.database import Base, get_db
from model.database_models import Incident, User


class SmsReceiptTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool,
        )
        self.addCleanup(engine.dispose)
        Base.metadata.create_all(engine)
        self.sessions = sessionmaker(bind=engine)

        def database():
            with self.sessions() as db:
                yield db

        app = FastAPI()
        app.include_router(sms.router, prefix="/api/sms")
        app.dependency_overrides[get_db] = database
        self.client = self.enterContext(TestClient(app))
        self.enterContext(patch.object(settings, "SMS_INGRESS_SECRET", "receipt-test-secret"))
        for action in ("publish", "notify_organizations", "score_and_escalate"):
            self.enterContext(patch.object(sms, action))

        self.sender = "9800000001"
        self.owner = self.account(self.sender)
        self.other = self.account("9800000002")

    def account(self, phone):
        with self.sessions.begin() as db:
            user = User(phone_number=phone, email=f"{phone}@example.test", name="Test citizen", age=30)
            db.add(user)
            db.flush()
            token = create_access_token({"sub": str(user.id)})
        return {"Authorization": f"Bearer {token}"}

    def receipt(self, body, headers):
        response = self.client.post("/api/sms/receipt", json={"body": body}, headers=headers)
        self.assertEqual(response.status_code, 200)
        return response.json()

    def forward(self, body):
        response = self.client.post(
            "/api/sms/ingress",
            json={"sender": "+977" + self.sender, "body": body},
            headers={"X-SMS-Secret": "receipt-test-secret"},
        )
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_gateway_receipt_confirms_only_the_matching_report_and_reporter(self):
        body = "SMS-M-TUU8RVJZ00-QA1234-01"
        self.assertEqual(self.receipt(body, self.owner), {"status": "unconfirmed"})

        unauthenticated = self.client.post("/api/sms/ingress", json={"sender": self.sender, "body": body})
        self.assertEqual(unauthenticated.status_code, 401)
        self.assertEqual(self.receipt(body, self.owner), {"status": "unconfirmed"})

        received = self.forward(body)
        self.assertEqual(received["status"], "received")
        self.assertEqual(self.receipt(body, self.other), {"status": "unconfirmed"})
        self.assertEqual(self.receipt(body, self.owner), {
            "status": "received", "reference": received["incident_id"],
        })

        repeat = self.forward(body)
        self.assertEqual(repeat["status"], "duplicate")
        self.assertEqual(repeat["incident_id"], received["incident_id"])
        with self.sessions() as db:
            self.assertEqual(db.query(Incident).count(), 1)

    def test_changed_emergency_kind_is_not_a_gateway_retry(self):
        original = "SMS-M-TUU8RVJZ00-QA1234-01"
        changed = "SMS-M-TUU8RVJZ00-QA1234-02"
        first = self.forward(original)
        self.assertEqual(self.receipt(changed, self.owner), {"status": "unconfirmed"})
        second = self.forward(changed)
        self.assertEqual(second["status"], "received")
        self.assertNotEqual(first["incident_id"], second["incident_id"])
        self.assertEqual(self.receipt(changed, self.owner), {
            "status": "received", "reference": second["incident_id"],
        })
