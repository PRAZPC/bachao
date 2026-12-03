"""Single place where phone numbers are put into their canonical form.

Canonical form = the 10-digit national number, no country code, no symbols
(for example 9812345678). Every lookup and every stored phone number must go
through canonicalize_phone so that "9812345678", "+977 98-12345678" and
"9779812345678" all refer to the same user. SMS sender numbers (+977...) use
the same functions.
"""
import re
from typing import Optional

NATIONAL_LENGTH = 10
COUNTRY_CODE = "977"


def canonicalize_phone(raw) -> str:
    """Return the 10-digit canonical form or raise ValueError."""
    if raw is None:
        raise ValueError("Phone number is required")
    digits = re.sub(r"\D", "", str(raw))
    if digits.startswith("00" + COUNTRY_CODE):
        digits = digits[2:]
    if digits.startswith(COUNTRY_CODE) and len(digits) == len(COUNTRY_CODE) + NATIONAL_LENGTH:
        digits = digits[len(COUNTRY_CODE):]
    if len(digits) != NATIONAL_LENGTH:
        raise ValueError(
            "Phone number must be 10 digits (the +977 country code is optional)"
        )
    return digits


def canonical_phone_or_none(raw) -> Optional[str]:
    """Like canonicalize_phone but returns None instead of raising (for lookups)."""
    try:
        return canonicalize_phone(raw)
    except ValueError:
        return None
