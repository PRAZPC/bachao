"""Live guardian tracking: how often a guardian's phone sends its position, and what others may see.

The server decides the pace. Every position answer carries next_update_in_s and the phone obeys it.
The numbers below are engineering assumptions that have NOT been tuned on real trips; this block is
the one place to change them.

- Far from the alert, one update every minute is enough. Close to it, the position matters more.
  The pace aims at about SENDS_BEFORE_ARRIVAL updates before arrival at an assumed speed, kept
  between MIN_INTERVAL_S and MAX_INTERVAL_S.
- A guardian who barely moved since the last send (under STATIONARY_M) is told to wait MAX_INTERVAL_S.
- Sending stops (no hint) when the alert is not in the ACCEPTED stage: ARRIVED, COMPLETED or closed.
- Only the latest position is kept. There is no history.
- The reporter gets a rounded distance and the age of the position, and only while the guardian is on
  the way and the position is fresh. Since the reporter live screen, the incident's own reporter (and nobody
  else, staff included, on the status route) also gets the accepted guardian's current position and a
  minutes-away estimate (reporter_position), under the same limits and gone at ARRIVED. No name, phone or
  history is added. Staff get the coordinates on /ws/incidents.
"""
import logging
import math
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger("bachao.tracking")

ASSUMED_SPEED_M_PER_S = 10.0
SENDS_BEFORE_ARRIVAL = 10
MIN_INTERVAL_S = 5
MAX_INTERVAL_S = 60
STATIONARY_M = 20
STALE_AFTER_S = 300
DISTANCE_STEP_KM = 0.05


def valid_position(lat, lng) -> bool:
    try:
        lat, lng = float(lat), float(lng)
    except (TypeError, ValueError):
        return False
    return math.isfinite(lat) and math.isfinite(lng) and abs(lat) <= 90 and abs(lng) <= 180


def apply_guardian_location(guardian, latitude: float, longitude: float, db, *, synthetic: bool = False):
    """Shared validated location write used by the authenticated endpoint and isolated replay adapter."""
    from services.guardian_service import GuardianService
    from model.database_models import Incident
    if not valid_position(latitude, longitude):
        raise ValueError("latitude or longitude is out of range")
    if synthetic:
        assigned = db.query(Incident).filter(Incident.assigned_guardian_id == guardian.id,
            Incident.source == "SIMULATION").first()
        if not guardian.user or not (guardian.user.email or "").startswith("replay-"):
            raise PermissionError("Synthetic guardian required")
        # During MOVING, the associated simulation must already have accepted this guardian.
        if not assigned:
            raise PermissionError("Synthetic guardian is not assigned to a simulation")
    previous = (guardian.current_lat, guardian.current_lng, guardian.last_location_update)
    updated = GuardianService.update_guardian_location(guardian.id, latitude, longitude, db)
    return updated, previous


def distance_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def next_interval_s(distance_to_alert_m: float, moved_since_last_m: Optional[float] = None) -> int:
    """Seconds the phone should wait before the next send."""
    if moved_since_last_m is not None and moved_since_last_m < STATIONARY_M:
        return MAX_INTERVAL_S
    eta_s = max(0.0, distance_to_alert_m) / ASSUMED_SPEED_M_PER_S
    value = int(round(eta_s / SENDS_BEFORE_ARRIVAL))
    return max(MIN_INTERVAL_S, min(MAX_INTERVAL_S, value))


def _naive_utc(dt):
    if dt is None:
        return None
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def position_age_s(updated_at, now: Optional[datetime] = None) -> Optional[int]:
    t = _naive_utc(updated_at)
    if t is None:
        return None
    now = now or datetime.utcnow()
    return max(0, int((now - t).total_seconds()))


def position_summary(incident, guardian, stage) -> dict:
    """What the reporter may see: a rounded distance and the age of the position, or nothing."""
    none = {"distance_km": None, "position_age_s": None}
    try:
        from model.database_models import IncidentStatus
        if incident.status != IncidentStatus.IN_PROGRESS or stage == "ARRIVED":
            return none
        if guardian.current_lat is None or guardian.current_lng is None:
            return none
        age = position_age_s(guardian.last_location_update)
        if age is None or age > STALE_AFTER_S:
            return none
        km = distance_m(guardian.current_lat, guardian.current_lng, incident.latitude, incident.longitude) / 1000.0
        return {"distance_km": round(round(km / DISTANCE_STEP_KM) * DISTANCE_STEP_KM, 2), "position_age_s": age}
    except Exception:
        logger.exception("position summary failed")
        return none


def reporter_position(incident, guardian, stage) -> dict:
    """The accepted guardian's current position for the incident's own reporter, or nothing.

    Same limits as position_summary (IN_PROGRESS, not ARRIVED, position fresh) and only at stage ACCEPTED.
    The caller decides who the reporter is; this function does not check that. minutes_away is the
    straight-line distance at the assumed speed, rounded up (there is no routing engine).
    """
    none = {"latitude": None, "longitude": None, "minutes_away": None}
    try:
        if stage != "ACCEPTED":
            return none
        if position_summary(incident, guardian, stage)["distance_km"] is None:
            return none
        d_m = distance_m(guardian.current_lat, guardian.current_lng, incident.latitude, incident.longitude)
        minutes = max(1, int(math.ceil(d_m / ASSUMED_SPEED_M_PER_S / 60.0)))
        return {
            "latitude": round(guardian.current_lat, 5),
            "longitude": round(guardian.current_lng, 5),
            "minutes_away": minutes,
        }
    except Exception:
        logger.exception("reporter position failed")
        return none


def record_tracking(guardian, previous, db) -> dict:
    """After a position was stored: tell staff and answer how long to wait. Never raises.

    previous is (lat, lng, updated_at) as it was before this send.
    """
    stop = {"next_update_in_s": None, "tracking": False}
    try:
        from services.incident_service import GuardianResponseService
        import ws.publish as ws_publish
        from ws.incidents import manager as incident_ws

        current = GuardianResponseService.get_current_alert(guardian.id, db)
        if current is None:
            return stop
        incident, stage, _eta = current
        if stage != "ACCEPTED":
            return stop
        d_m = distance_m(guardian.current_lat, guardian.current_lng, incident.latitude, incident.longitude)
        moved = None
        if previous and previous[0] is not None and previous[1] is not None:
            moved = distance_m(previous[0], previous[1], guardian.current_lat, guardian.current_lng)
        interval = next_interval_s(d_m, moved)
        ws_publish.publish(incident_ws, {
            "event": "GUARDIAN_LOCATION",
            "incident_id": incident.id,
            "guardian_id": guardian.id,
            "latitude": guardian.current_lat,
            "longitude": guardian.current_lng,
            "distance_km": round(d_m / 1000.0, 2),
            "updated_at": _naive_utc(guardian.last_location_update).isoformat() if guardian.last_location_update else None,
        })
        return {"next_update_in_s": interval, "tracking": True}
    except Exception:
        logger.exception("tracking failed")
        return stop
