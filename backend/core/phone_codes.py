"""In-memory verification challenges for the local test sender.

The configured test code stays on the server. This sender is enabled only
for the isolated development backend or an explicitly enabled test instance.
Production delivery will need a sender and shared challenge storage.
"""
import os
from dataclasses import dataclass
from math import ceil
from threading import Lock
from time import monotonic
from uuid import uuid4

from fastapi import HTTPException

from core.dev_otp import DEV_OTP_ENABLED, VERIFY_PHONE_OTP

RESEND_SECONDS = 30
CODE_LIFETIME_SECONDS = 300


@dataclass(frozen=True)
class Challenge:
    id: str
    resend_at: float
    expires_at: float


class TestPhoneCodeSender:
    def __init__(self):
        self.challenges: dict[str, Challenge] = {}
        self.lock = Lock()

    def send(self, phone_number: str) -> dict:
        if not DEV_OTP_ENABLED or not (os.getenv("BACHAO_DEV_INSTANCE") or
                                       os.getenv("BACHAO_TEST_OTP_DELIVERY") == "1"):
            raise HTTPException(status_code=503, detail="Code delivery is unavailable")

        with self.lock:
            now = monotonic()
            previous = self.challenges.get(phone_number)
            if previous and previous.resend_at > now:
                # A repeated request after an interrupted response recovers the same challenge.
                return self.receipt(previous, now)
            self.challenges = {
                phone: challenge for phone, challenge in self.challenges.items()
                if challenge.expires_at > now
            }
            challenge = Challenge(str(uuid4()), now + RESEND_SECONDS, now + CODE_LIFETIME_SECONDS)
            self.challenges[phone_number] = challenge
            return self.receipt(challenge, now)

    @staticmethod
    def receipt(challenge: Challenge, now: float) -> dict:
        return {
            "challenge_id": challenge.id,
            "retry_after_seconds": ceil(challenge.resend_at - now),
            "expires_in_seconds": ceil(challenge.expires_at - now),
        }

    def verify(self, phone_number: str, challenge_id: str, otp: int) -> bool:
        if not DEV_OTP_ENABLED:
            return False
        with self.lock:
            challenge = self.challenges.get(phone_number)
            if not challenge or challenge.id != challenge_id or challenge.expires_at <= monotonic():
                raise HTTPException(status_code=410, detail="Code expired")
            if otp != VERIFY_PHONE_OTP:
                return False
            del self.challenges[phone_number]
            return True


test_phone_codes = TestPhoneCodeSender()
