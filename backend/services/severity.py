"""
Incident severity scoring.

FIRST VERSION, NOT VALIDATED: every weight below is a guess until real cases exist.
All the numbers live in the CONFIG block so they are easy to change.

What it does
  - Works out a score 0-100, a level (critical, high, medium, low) and short reasons,
    on the server, after the incident is saved. The person in danger answers nothing extra.
  - The score only orders and raises priority. Nothing is hidden or dropped because of a low score.
  - No sensitive traits (age, medical details) are used.
  - Scoring never raises: an SOS must not fail or slow down because of it.
  - Only the critical level escalates, once per incident (note, widened guardian search, live event).

Signals used today: type, the optional sub_type the app sends, other reports of the same type
nearby (corroboration), repeat sends by the same person, waiting time with no guardian
(added when a list is read, not stored), and location quality (reason only, no points).
"""
import json
import logging
from datetime import datetime, timedelta
from typing import Optional

from sqlalchemy import or_

from model.database_models import Incident, IncidentStatus
from services.guardian_service import GuardianService

logger = logging.getLogger("bachao.severity")

# ---------------------------------------------------------------- CONFIG (guesses)
TYPE_BASE = {
    "Medical": 55,
    "Fire": 55,
    "Natural Disaster": 50,
    "Police": 45,
    "Accident": 45,
    "General": 30,
}
DEFAULT_BASE = 40

# Base score for a more exact kind, per incident type (ids come from the app's sub-emergency screens).
SUB_TYPE_BASE = {
    "Medical": {
        "cardiac_arrest": 90, "gunshot": 90,
        "choking": 85, "anaphylaxis": 85, "drowning": 85, "suicide": 85, "stab": 85,
        "unconscious": 80, "stroke": 80, "electrocution": 80,
        "heart": 75, "breathing": 75, "overdose": 75,
        "bleeding": 70, "chest_pain": 70, "head_trauma": 70, "childbirth": 70,
        "spine_injury": 65, "seizure": 65, "poisoning": 65, "burn": 65,
        "asthma": 60, "snake_bite": 60,
        "injury": 50, "fall": 50,
        "fracture": 45,
        "ear_injury": 25,
        "dental": 15,
    },
    "Police": {
        "shooting": 90, "murder": 90, "hostage": 90, "terrorism": 90,
        "kidnapping": 85, "attempted_murder": 85, "stabbing": 85,
        "armed_assault": 80, "bomb_threat": 80,
        "child_abuse": 75, "human_trafficking": 75, "gunfire": 75,
        "armed_robbery": 70, "home_invasion": 70,
        "carjacking": 65, "weapon_brandishing": 65,
        "assault": 60, "death_threat": 60,
        "robbery": 55,
        "threat": 50,
        "stalking": 45,
        "theft": 20, "vandalism": 20,
        "shoplifting": 10, "noise_complaint": 10, "loitering": 10,
    },
}

# Points for other open reports of the same type, close in place and time (by how many).
CORROBORATION_POINTS = (0, 10, 15, 20)   # 0, 1, 2, 3 or more
CORROBORATION_RADIUS_KM = 1.0
CORROBORATION_WINDOW_MIN = 30

# Points for repeat sends by the same person (same user or same sender phone).
REPEAT_POINTS = (0, 15, 25)              # 0, 1, 2 or more
REPEAT_WINDOW_MIN = 10

# Waiting with no guardian: added when a list is read, never stored.
WAITING_STEP_MIN = 2
WAITING_STEP_POINTS = 1
WAITING_MAX_POINTS = 15

LEVELS = (("critical", 80), ("high", 60), ("medium", 40))   # below the last one: low
LEVEL_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}

# What a critical incident does beyond ordering.
ESCALATION_GUARDIAN_LIMIT = 15
ESCALATION_RADIUS_KM = 100.0

RELATED_CAP = 20
# -------------------------------------------------------------------------------


def level_for(score: int) -> str:
    for name, minimum in LEVELS:
        if score >= minimum:
            return name
    return "low"


def compute_severity(type_value: str, sub_type: Optional[str] = None, corroborating: int = 0,
                     repeats: int = 0, location_confidence: Optional[str] = None) -> dict:
    """Pure function: the same inputs always give the same answer."""
    reasons = []
    sub_base = SUB_TYPE_BASE.get(type_value, {}).get(sub_type) if sub_type else None
    if sub_base is not None:
        base = sub_base
        reasons.append("Kind %s (base %d)" % (sub_type, base))
    else:
        base = TYPE_BASE.get(type_value, DEFAULT_BASE)
        reasons.append("Type %s (base %d)" % (type_value, base))
    score = base

    c = min(max(int(corroborating), 0), len(CORROBORATION_POINTS) - 1)
    if CORROBORATION_POINTS[c]:
        score += CORROBORATION_POINTS[c]
        reasons.append("%d other report(s) of the same type nearby (+%d)" % (corroborating, CORROBORATION_POINTS[c]))

    r = min(max(int(repeats), 0), len(REPEAT_POINTS) - 1)
    if REPEAT_POINTS[r]:
        score += REPEAT_POINTS[r]
        reasons.append("Sent again by the same person, %d time(s) (+%d)" % (repeats, REPEAT_POINTS[r]))

    if location_confidence == "unreliable":
        reasons.append("Position is old or imprecise: search a wide area (no score change)")

    score = max(0, min(100, score))
    return {
        "score": score,
        "level": level_for(score),
        "reasons": reasons,
        "inputs": {
            "type": type_value, "sub_type": sub_type, "corroborating": corroborating,
            "repeats": repeats, "location_confidence": location_confidence,
        },
    }


def _naive(dt):
    if dt is None:
        return None
    return dt.replace(tzinfo=None) if dt.tzinfo is not None else dt


def _is_open(incident) -> bool:
    return incident.status in (IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS)


def _inputs(db, incident):
    """Other open reports of the same type nearby, and other reports by the same person."""
    created = _naive(incident.created_at) or datetime.utcnow()

    repeats = []
    conds = []
    if incident.creator_id is not None:
        conds.append(Incident.creator_id == incident.creator_id)
    if incident.sender_phone:
        conds.append(Incident.sender_phone == incident.sender_phone)
    if conds:
        window = timedelta(minutes=REPEAT_WINDOW_MIN)
        rows = (db.query(Incident).filter(Incident.id != incident.id, or_(*conds))
                .order_by(Incident.id.desc()).limit(200).all())
        for other in rows:
            t = _naive(other.created_at)
            if t is not None and abs(created - t) <= window:
                repeats.append(other)
    repeat_ids = {o.id for o in repeats}

    near = []
    window = timedelta(minutes=CORROBORATION_WINDOW_MIN)
    candidates = (db.query(Incident)
                  .filter(Incident.id != incident.id, Incident.type == incident.type,
                          Incident.status.in_([IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS]))
                  .order_by(Incident.id.desc()).limit(500).all())
    for other in candidates:
        if other.id in repeat_ids:
            continue  # one person sending twice is a repeat, not a second witness
        t = _naive(other.created_at)
        if t is None or abs(created - t) > window:
            continue
        km = GuardianService.calculate_distance(incident.latitude, incident.longitude,
                                                other.latitude, other.longitude)
        if km <= CORROBORATION_RADIUS_KM:
            near.append(other)
    return near, repeats


def _escalate(db, incident, result) -> None:
    """Critical only, once per incident."""
    if incident.escalated_at is not None or result["level"] != "critical" or not _is_open(incident):
        return
    incident.escalated_at = datetime.utcnow()
    line = "[auto] Escalated: critical severity %d. Guardian search widened to %d km." % (
        result["score"], int(ESCALATION_RADIUS_KM))
    incident.notes = (incident.notes + "\n" if incident.notes else "") + line
    db.commit()

    guardians = GuardianService.find_nearest_guardians(
        incident.latitude, incident.longitude,
        limit=ESCALATION_GUARDIAN_LIMIT, max_distance_km=ESCALATION_RADIUS_KM, db=db)
    from ws.incidents import manager as incident_ws
    from ws.guardians import manager as guardian_ws
    from ws.publish import publish
    event = {
        "event": "INCIDENT_ESCALATED",
        "incident": {
            "id": incident.id,
            "external_id": incident.external_id,
            "type": incident.type.value,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "severity_score": result["score"],
            "severity_level": result["level"],
        },
        "reasons": result["reasons"],
        "guardians": [{"id": g.id, "user_id": g.user_id} for g in guardians],
    }
    publish(incident_ws, event)
    publish(guardian_ws, event)
    logger.info("severity: incident %s escalated, %d guardian(s) in the wide search",
                incident.external_id, len(guardians))


def _apply(db, incident) -> list:
    near, repeats = _inputs(db, incident)
    result = compute_severity(incident.type.value, getattr(incident, "sub_type", None),
                              len(near), len(repeats), incident.location_confidence)
    incident.severity_score = result["score"]
    incident.severity_level = result["level"]
    incident.severity_reasons = json.dumps(result["reasons"])
    db.commit()
    logger.info("severity: incident=%s inputs=%s score=%d level=%s",
                incident.external_id, result["inputs"], result["score"], result["level"])
    _escalate(db, incident, result)
    return [o for o in near + repeats if _is_open(o)]


def score_and_escalate(db, incident) -> None:
    """Score a new incident and the open ones it relates to. Never raises."""
    try:
        related = _apply(db, incident)
    except Exception:
        logger.exception("severity: scoring failed for an incident (the report is saved)")
        try:
            db.rollback()
        except Exception:
            pass
        return
    seen = {incident.id}
    for other in related[:RELATED_CAP]:
        if other.id in seen:
            continue
        seen.add(other.id)
        try:
            _apply(db, other)
        except Exception:
            logger.exception("severity: rescoring a related incident failed")
            try:
                db.rollback()
            except Exception:
                pass


def severity_view(incident, now: Optional[datetime] = None) -> dict:
    """Score, level and reasons for display, with the waiting bonus added at read time."""
    stored = getattr(incident, "severity_score", None)
    if stored is None:
        base = compute_severity(incident.type.value, getattr(incident, "sub_type", None), 0, 0,
                                getattr(incident, "location_confidence", None))
        score = base["score"]
        reasons = base["reasons"] + ["Older incident, scored from its type only"]
    else:
        score = stored
        try:
            reasons = list(json.loads(getattr(incident, "severity_reasons", None) or "[]"))
        except Exception:
            reasons = []

    created = _naive(getattr(incident, "created_at", None))
    if (created is not None and incident.status == IncidentStatus.ACTIVE
            and getattr(incident, "assigned_guardian_id", None) is None):
        minutes = ((_naive(now) or datetime.utcnow()) - created).total_seconds() / 60.0
        points = min(WAITING_MAX_POINTS, int(minutes // WAITING_STEP_MIN) * WAITING_STEP_POINTS)
        if points > 0:
            score = min(100, score + points)
            reasons = reasons + ["Waiting %d min with no guardian (+%d)" % (int(minutes), points)]

    return {
        "score": score,
        "level": level_for(score),
        "reasons": reasons,
        "escalated": getattr(incident, "escalated_at", None) is not None,
    }


def severity_fields(incident, now: Optional[datetime] = None) -> dict:
    """Fields for API output. Never raises."""
    try:
        v = severity_view(incident, now)
        return {
            "severity_score": v["score"],
            "severity_level": v["level"],
            "severity_reasons": v["reasons"],
            "escalated": v["escalated"],
            "sub_type": getattr(incident, "sub_type", None),
        }
    except Exception:
        logger.exception("severity: could not read severity fields")
        return {"severity_score": None, "severity_level": None, "severity_reasons": [],
                "escalated": False, "sub_type": None}


def report_sort_key(incident, view: dict):
    """Open incidents first by level then score; closed ones after (the caller's order is kept)."""
    if _is_open(incident):
        return (0, LEVEL_RANK.get(view["level"], 3), -view["score"])
    return (1, 0, 0)
