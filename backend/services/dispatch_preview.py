from datetime import datetime, timedelta, timezone
from math import ceil
from statistics import median

from sqlalchemy import func
from sqlalchemy.orm import Session

from model.database_models import GuardianResponse, Incident, IncidentType
from services.guardian_service import DEFAULT_DISPATCH_RADIUS_KM, GuardianService

_LOOKBACK_DAYS = 30
_MINIMUM_REPLIES = 5


def dispatch_preview(db: Session, user_id: int, incident_type: IncidentType, lat: float, lng: float) -> dict:
    nearby_guardians = GuardianService.find_nearest_guardians(
        lat, lng, limit=None, db=db, exclude_user_id=user_id,
    )
    estimate = None
    if nearby_guardians:
        estimate = _recent_reply_estimate(db, incident_type, lat, lng)
    return {
        "guardians_nearby": len(nearby_guardians),
        "radius_km": DEFAULT_DISPATCH_RADIUS_KM,
        "estimated_reply_min": estimate,
    }


def _recent_reply_estimate(db: Session, incident_type: IncidentType, lat: float, lng: float) -> int | None:
    recent = datetime.now(timezone.utc) - timedelta(days=_LOOKBACK_DAYS)
    latitude_margin = DEFAULT_DISPATCH_RADIUS_KM / 110  # Conservative bound before measuring the actual distance.
    area = (
        db.query(Incident.id, Incident.latitude, Incident.longitude, Incident.created_at)
        .filter(
            Incident.type == incident_type,
            Incident.source == "APP",
            Incident.created_at >= recent,
            Incident.latitude.between(lat - latitude_margin, lat + latitude_margin),
        )
        .order_by(Incident.created_at.desc(), Incident.id.desc())
        .limit(1000)
        .subquery()
    )
    rows = (
        db.query(area.c.latitude, area.c.longitude, area.c.created_at, func.min(GuardianResponse.response_time))
        .join(GuardianResponse, GuardianResponse.incident_id == area.c.id)
        .filter(
            GuardianResponse.response_type == "ACCEPTED",
            GuardianResponse.response_time >= area.c.created_at,
        )
        .group_by(area.c.id, area.c.latitude, area.c.longitude, area.c.created_at)
        .all()
    )
    reply_seconds = [
        (accepted_at - reported_at).total_seconds()
        for incident_lat, incident_lng, reported_at, accepted_at in rows
        if GuardianService.calculate_distance(lat, lng, incident_lat, incident_lng) <= DEFAULT_DISPATCH_RADIUS_KM
    ]
    if len(reply_seconds) < _MINIMUM_REPLIES:
        return None
    return max(1, ceil(median(reply_seconds) / 60))
