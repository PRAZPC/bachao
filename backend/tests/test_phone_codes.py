from unittest import TestCase
from unittest.mock import patch

from fastapi import HTTPException

from core import phone_codes
from core.dev_otp import VERIFY_PHONE_OTP


class PhoneCodeTests(TestCase):
    @patch("core.phone_codes.DEV_OTP_ENABLED", True)
    @patch.dict("os.environ", {"BACHAO_TEST_OTP_DELIVERY": "1"})
    def test_resend_and_expiry(self):
        sender = phone_codes.TestPhoneCodeSender()
        phone = "9800000000"
        with patch("core.phone_codes.monotonic", return_value=100) as clock:
            original = sender.send(phone)
            self.assertEqual(set(original), {"challenge_id", "retry_after_seconds", "expires_in_seconds"})
            self.assertEqual(original["retry_after_seconds"], 30)
            clock.return_value = 129
            duplicate = sender.send(phone)
            self.assertEqual(duplicate["challenge_id"], original["challenge_id"])
            self.assertEqual(duplicate["retry_after_seconds"], 1)
            self.assertEqual(duplicate["expires_in_seconds"], 271)

            clock.return_value = 130
            replacement = sender.send(phone)
            self.assertNotEqual(replacement["challenge_id"], original["challenge_id"])
            with self.assertRaises(HTTPException) as rejected:
                sender.verify(phone, original["challenge_id"], VERIFY_PHONE_OTP)
            self.assertEqual(rejected.exception.status_code, 410)
            self.assertFalse(sender.verify(phone, replacement["challenge_id"], 999999))
            with self.assertRaises(HTTPException):
                sender.verify("9800000001", replacement["challenge_id"], VERIFY_PHONE_OTP)
            clock.return_value = 430
            with self.assertRaises(HTTPException) as expired:
                sender.verify(phone, replacement["challenge_id"], VERIFY_PHONE_OTP)
            self.assertEqual(expired.exception.status_code, 410)

            recovered = sender.send(phone)
            self.assertTrue(sender.verify(phone, recovered["challenge_id"], VERIFY_PHONE_OTP))
            with self.assertRaises(HTTPException):
                sender.verify(phone, recovered["challenge_id"], VERIFY_PHONE_OTP)

    @patch("core.phone_codes.DEV_OTP_ENABLED", False)
    @patch.dict("os.environ", {"BACHAO_TEST_OTP_DELIVERY": "1"})
    def test_disabled_development_otp_cannot_issue_test_codes(self):
        with self.assertRaises(HTTPException) as disabled:
            phone_codes.TestPhoneCodeSender().send("9800000000")
        self.assertEqual(disabled.exception.status_code, 503)

    @patch("core.phone_codes.DEV_OTP_ENABLED", True)
    @patch.dict("os.environ", {"BACHAO_TEST_OTP_DELIVERY": "0", "BACHAO_DEV_INSTANCE": ""})
    def test_test_sender_requires_a_local_instance_or_explicit_opt_in(self):
        with self.assertRaises(HTTPException) as disabled:
            phone_codes.TestPhoneCodeSender().send("9800000000")
        self.assertEqual(disabled.exception.status_code, 503)
