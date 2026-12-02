"""
DEV-ONLY one-time passwords  (single place for every hardcoded OTP).

There is no SMS/OTP provider yet, so these fixed codes stand in for one.
Anyone who knows a registered phone number can log in with them, so they
must never be enabled in a real deployment. Set BACHAO_DEV_OTP=0 to turn
them off (then no OTP is accepted until a real provider is wired in).

The app mirrors the verify-phone code in app/config/devAuth.ts (UI hint only).
"""
import os

DEV_OTP_ENABLED = os.getenv("BACHAO_DEV_OTP", "1") == "1"

VERIFY_PHONE_OTP = 123456  # POST /users/verify-phone (unified login + registration)
REGISTER_STEP1_OTP = 123456  # POST /users/register/step1
LOGIN_OTP = 1234           # POST /users/login


def otp_matches(provided, expected: int) -> bool:
    return DEV_OTP_ENABLED and provided is not None and provided == expected
