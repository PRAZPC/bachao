from datetime import datetime, timedelta, timezone

from sqlalchemy import func
from sqlalchemy.orm import Session

from model.database_models import Guardian, GuardianResponse, Incident


NEPAL_TIME = timezone(timedelta(hours=5, minutes=45))


def _utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def _reports(db: Session, user_id: int):
    # Anonymous SMS receipts remain subject to the existing receipt lookup.
    return db.query(Incident).filter(
        Incident.creator_id == user_id,
        Incident.external_id.isnot(None),
    )


def _first_responses(db: Session, user_id: int):
    return (
        db.query(
            GuardianResponse.incident_id.label("incident_id"),
            func.min(GuardianResponse.response_time).label("first_accepted"),
        )
        .join(Incident, Incident.id == GuardianResponse.incident_id)
        .filter(
            Incident.creator_id == user_id,
            Incident.external_id.isnot(None),
            GuardianResponse.response_type == "ACCEPTED",
        )
        .group_by(GuardianResponse.incident_id)
        .subquery()
    )


def _entry(incident: Incident, accepted_at: datetime | None) -> dict:
    created = _utc(incident.created_at)
    elapsed = (_utc(accepted_at) - created).total_seconds() if accepted_at else None
    return {
        "reference": incident.external_id,
        "type": incident.type.value,
        "sub_type": incident.sub_type,
        "status": incident.status.value,
        "created_at": created.isoformat(),
        "closed_at": _utc(incident.resolved_at).isoformat() if incident.resolved_at else None,
        "reply_minutes": round(elapsed / 60) if elapsed is not None and elapsed >= 0 else None,
    }


def reporter_activity(db: Session, user_id: int, limit: int, now: datetime | None = None) -> dict:
    today = _utc(now or datetime.now(timezone.utc)).astimezone(NEPAL_TIME)
    week = (today - timedelta(days=today.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    year = today.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)

    reports = _reports(db, user_id)
    responses = _first_responses(db, user_id)
    with_replies = reports.outerjoin(responses, responses.c.incident_id == Incident.id)
    recent = (
        with_replies.add_columns(responses.c.first_accepted)
        .order_by(Incident.created_at.desc(), Incident.id.desc())
        .limit(limit)
        .all()
    )
    weekly = (
        with_replies.with_entities(Incident.created_at, responses.c.first_accepted)
        .filter(Incident.created_at >= week.astimezone(timezone.utc))
        .all()
    )

    days = [{"reports": 0, "replies": 0} for _ in range(7)]
    for created, accepted in weekly:
        day = days[_utc(created).astimezone(NEPAL_TIME).weekday()]
        day["reports"] += 1
        day["replies"] += int(accepted is not None)

    reply_seconds = [
        (_utc(accepted) - _utc(created)).total_seconds()
        for created, accepted in (
            with_replies.with_entities(Incident.created_at, responses.c.first_accepted)
            .filter(
                Incident.created_at >= year.astimezone(timezone.utc),
                responses.c.first_accepted >= Incident.created_at,
            )
            .all()
        )
    ]
    met = (
        db.query(func.count(func.distinct(GuardianResponse.guardian_id)))
        .join(Incident, Incident.id == GuardianResponse.incident_id)
        .filter(Incident.creator_id == user_id, GuardianResponse.response_type.in_(("ARRIVED", "COMPLETED")))
        .scalar()
    )
    helped = (
        db.query(func.count(func.distinct(Incident.creator_id)))
        .select_from(GuardianResponse)
        .join(Incident, Incident.id == GuardianResponse.incident_id)
        .join(Guardian, Guardian.id == GuardianResponse.guardian_id)
        .filter(
            Guardian.user_id == user_id,
            GuardianResponse.response_type.in_(("ARRIVED", "COMPLETED")),
            Incident.creator_id != user_id,
        )
        .scalar()
    )
    last_day = _utc(recent[0][0].created_at).astimezone(NEPAL_TIME).date() if recent else None
    return {
        "reports_this_year": reports.filter(Incident.created_at >= year.astimezone(timezone.utc)).count(),
        "average_reply_minutes": round(sum(reply_seconds) / len(reply_seconds) / 60) if reply_seconds else None,
        "days_since_last_report": max(0, (today.date() - last_day).days) if last_day else None,
        "guardians_met": met or 0,
        "neighbours_helped": helped or 0,
        "week": days,
        "recent": [_entry(report, accepted) for report, accepted in recent],
    }


def reporter_alerts(db: Session, user_id: int, limit: int) -> list[dict]:
    reports = (
        _reports(db, user_id)
        .order_by(func.coalesce(Incident.updated_at, Incident.created_at).desc(), Incident.id.desc())
        .limit(limit)
        .all()
    )
    if not reports:
        return []

    events = (
        db.query(GuardianResponse.incident_id, GuardianResponse.response_type, func.min(GuardianResponse.response_time))
        .filter(
            GuardianResponse.incident_id.in_([report.id for report in reports]),
            GuardianResponse.response_type.in_(("ACCEPTED", "ARRIVED")),
        )
        .group_by(GuardianResponse.incident_id, GuardianResponse.response_type)
        .all()
    )
    by_report = {report.id: [("received", report.created_at)] for report in reports}
    for report_id, kind, timestamp in events:
        if timestamp is not None:
            by_report[report_id].append((kind.lower(), timestamp))
    for report in reports:
        if report.resolved_at:
            by_report[report.id].append(("closed", report.resolved_at))
    alerts = [
        {
            "id": report.external_id + ":" + kind,
            "reference": report.external_id,
            "type": report.type.value,
            "status": report.status.value,
            "kind": kind,
            "occurred_at": _utc(timestamp).isoformat(),
        }
        for report in reports
        for kind, timestamp in by_report[report.id]
    ]
    return sorted(alerts, key=lambda alert: (alert["occurred_at"], alert["id"]), reverse=True)[:limit]
