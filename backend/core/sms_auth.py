"""Shared-secret check for POST /api/sms/ingress (the Android gateway phone).

The gateway sends the secret in the X-SMS-Secret header; the server compares it with the
SMS_INGRESS_SECRET setting using a constant-time comparison.
  - missing header            -> 401
  - wrong secret              -> 403
  - secret not configured     -> 503 (fail closed), except while debug is on (local development),
                                 where the route stays open and one warning is logged.
The secret is never logged or returned.
"""
import hmac
import logging
from typing import Optional

from fastapi import Header, HTTPException

from core.config import settings

HEADER_NAME = "X-SMS-Secret"
logger = logging.getLogger("bachao.sms")
_warned_open = False


def require_gateway_secret(x_sms_secret: Optional[str] = Header(default=None, alias=HEADER_NAME)):
    global _warned_open
    expected = (settings.SMS_INGRESS_SECRET or "").strip()
    if not expected:
        if settings.debug:
            if not _warned_open:
                logger.warning("SMS_INGRESS_SECRET is not set: /api/sms/ingress is open (debug mode only)")
                _warned_open = True
            return
        raise HTTPException(status_code=503, detail="SMS ingress is not configured")
    if not x_sms_secret:
        raise HTTPException(status_code=401, detail="Gateway secret required")
    if not hmac.compare_digest(x_sms_secret.encode("utf-8"), expected.encode("utf-8")):
        raise HTTPException(status_code=403, detail="Invalid gateway secret")
