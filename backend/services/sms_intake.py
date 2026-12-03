"""Helpers for SOS texts forwarded by the gateway phone."""
import re
from datetime import datetime, timedelta
from typing import List, Optional

from sqlalchemy import desc

from model.database_models import Incident

REPEAT_WINDOW = timedelta(hours=1)
COUNTRY_CODE = "977"
_REFERENCE = re.compile(r"(?:SMS|SOS)-[A-Z]-[0-9A-Z]+-([0-9A-Z]{2,16})(?![0-9A-Z])")


def reference_note(body: str) -> Optional[str]:
    """The note stored on the incident for the ID at the end of the text, if it has one."""
    match = _REFERENCE.search(body.upper())
    return f"SMS reference {match.group(1)}" if match else None


def clean_sender(sender: Optional[str]) -> Optional[str]:
    """Remove spacing from phone numbers; other sender names are only trimmed."""
    if not sender:
        return None
    sender = sender.strip()
    if re.fullmatch(r"\+?[\d\s\-()]+", sender):
        sender = re.sub(r"[\s\-()]", "", sender)
    return sender or None


def phone_variants(sender: Optional[str]) -> List[str]:
    """The ways one number may have been registered: with or without the country code."""
    if not sender:
        return []
    found = [sender]
    digits = sender.lstrip("+")
    if digits.isdigit():
        if digits.startswith(COUNTRY_CODE) and len(digits) == 13:
            digits = digits[3:]
        if len(digits) == 10:
            found += [digits, "+" + COUNTRY_CODE + digits, COUNTRY_CODE + digits]
    return list(dict.fromkeys(found))


def _key(text: str) -> str:
    return "".join(ch for ch in text.lower() if ch.isalnum())


def find_repeat(db, note: Optional[str], sender: Optional[str], data) -> Optional[Incident]:
    """A recent incident made from the same text by the same sender. Texts without an ID never match."""
    if not note:
        return None
    matches = (
        db.query(Incident)
        .filter(
            Incident.source == data.source,
            Incident.description == note,
            Incident.sender_phone == sender,
            Incident.latitude == data.lat,
            Incident.longitude == data.lng,
        )
        .order_by(desc(Incident.id))
        .all()
    )
    for incident in matches:
        age = datetime.utcnow() - incident.created_at.replace(tzinfo=None)
        if age < REPEAT_WINDOW and _key(incident.type.value) == _key(data.type):
            return incident
    return None
