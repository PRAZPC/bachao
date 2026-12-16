from datetime import datetime, timedelta, timezone

from sqlalchemy import case, func, literal, select, union_all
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
        "resolution_source": incident.resolution_source,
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
    reports = _reports(db, user_id).with_entities(
        Incident.id, Incident.external_id, Incident.type, Incident.status,
        Incident.created_at, Incident.resolved_at,
    ).cte("reporter_reports")

    received = select(
        reports.c.id.label("report_id"), literal("received").label("kind"),
        reports.c.created_at.label("occurred_at"), literal(0).label("sequence"),
    ).where(reports.c.created_at.is_not(None))

    responses = (
        select(
            GuardianResponse.incident_id, func.lower(GuardianResponse.response_type),
            func.min(GuardianResponse.response_time),
            case((GuardianResponse.response_type == "ARRIVED", 2), else_=1),
        )
        .join(reports, reports.c.id == GuardianResponse.incident_id)
        .where(
            GuardianResponse.response_type.in_(("ACCEPTED", "ARRIVED")),
            GuardianResponse.response_time.is_not(None),
        )
        .group_by(GuardianResponse.incident_id, GuardianResponse.response_type)
    )

    closed = select(
        reports.c.id, literal("closed"), reports.c.resolved_at, literal(3),
    ).where(reports.c.resolved_at.is_not(None))

    events = union_all(received, responses, closed).subquery()
    # An arrival can be newer than the incident's last update, so apply the
    # limit only after all lifecycle events have been ordered.
    alerts = db.execute(
        select(reports.c.external_id, reports.c.type, reports.c.status, events.c.kind, events.c.occurred_at)
        .join(events, events.c.report_id == reports.c.id)
        .order_by(events.c.occurred_at.desc(), reports.c.external_id.desc(), events.c.sequence.desc())
        .limit(limit)
    )
    return [
        {
            "id": reference + ":" + kind,
            "reference": reference,
            "type": incident_type.value,
            "status": status.value,
            "kind": kind,
            "occurred_at": _utc(timestamp).isoformat(),
        }
        for reference, incident_type, status, kind, timestamp in alerts
    ]
