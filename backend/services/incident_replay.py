"""Staff replay adapter. All fixtures are marked SIMULATION and stay in the selected DB."""
import os
import uuid
import json
from datetime import datetime
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError, OperationalError
from model.database_models import User, UserRole, Guardian, Incident, IncidentType, IncidentStatus, GuardianResponse, ReplayExecution, ReplayEvent
from services.incident_service import GuardianResponseService, GuardianResponseError
from services.routing import road_route
from services.guardian_tracking import apply_guardian_location


def require_isolated_database(db: Session) -> None:
    url = str(db.get_bind().url)
    allowed = os.getenv("BACHAO_REPLAY_ENABLED", "").lower() == "true"
    configured = os.getenv("BACHAO_REPLAY_DB_URL", "")
    # Memory DBs are inherently isolated. File DBs require an explicit exact URL
    # allow-list and an unmistakable replay filename; a flag alone is insufficient.
    memory = url.startswith("sqlite") and (":memory:" in url or url.endswith("sqlite://"))
    isolated_file = (url.startswith("sqlite") and configured == url
                     and "replay" in url.lower() and "bachao.db" not in url.lower())
    if not allowed or not (memory or isolated_file):
        raise PermissionError("Replay is enabled only on an explicitly enabled isolated SQLite test database")


def fixtures(db: Session):
    require_isolated_database(db)
    guardians = db.query(Guardian).join(User).filter(User.email.like("replay-%@example.invalid"),
        Guardian.certificate_photo_path == "SIMULATION", Guardian.certificate_type == "Simulation").all()
    # The pair of service-owned markers is required; a generic SIMULATION source
    # can be used by future adapters and must never make a record cleanup-eligible.
    incidents = db.query(Incident).filter(Incident.source == "SIMULATION",
        Incident.external_id.like("SIM-%"), Incident.description == "Synthetic replay fixture").order_by(Incident.id.desc()).all()
    return incidents, guardians


def create_fixtures(db: Session):
    require_isolated_database(db)
    stamp = datetime.utcnow().strftime("%Y%m%d%H%M%S%f")
    user = User(phone_number="sim" + stamp[-10:], email=f"replay-{stamp}@example.invalid", name="Synthetic Guardian", age=30, role=UserRole.GUARDIAN, is_verified=True)
    db.add(user); db.flush()
    guardian = Guardian(user_id=user.id, certificate_type="Simulation", certificate_photo_path="SIMULATION", is_available=True, is_approved=True, current_lat=27.70, current_lng=85.33, last_location_update=datetime.utcnow())
    incident = Incident(external_id="SIM-" + stamp, type=IncidentType.MEDICAL, latitude=27.71, longitude=85.32, source="SIMULATION", status=IncidentStatus.ACTIVE, description="Synthetic replay fixture")
    db.add_all([guardian, incident]); db.commit(); db.refresh(guardian); db.refresh(incident)
    return incident, guardian


def replay(db: Session, incident: Incident, guardian: Guardian):
    require_isolated_database(db)
    if incident.source != "SIMULATION" or guardian.user.email is None or not guardian.user.email.startswith("replay-"):
        raise PermissionError("Replay accepts synthetic fixtures only")
    previous = db.query(ReplayExecution).filter_by(incident_id=incident.id).order_by(ReplayExecution.started_at.desc()).first()
    if previous and previous.status == "completed":
        raise ValueError("Completed replay cannot be run again")
    if previous and previous.status == "running":
        raise ValueError("A replay attempt is already running")
    if incident.status == IncidentStatus.RESOLVED:
        raise ValueError("Resolved synthetic incidents cannot be replayed again")
    execution = ReplayExecution(id=str(uuid.uuid4()), incident_id=incident.id, guardian_id=guardian.id,
        retry_count=(previous.retry_count + 1 if previous else 0), previous_execution_id=(previous.id if previous else None))
    db.add(execution)
    try:
        db.commit()
    except (IntegrityError, OperationalError) as exc:
        db.rollback()
        raise ValueError("Another replay attempt already owns this incident") from exc
    results = []
    def event(name, result, details=None):
        occurred = datetime.utcnow()
        db.add(ReplayEvent(execution_id=execution.id, event=name, result=result, occurred_at=occurred,
                           details=json.dumps(details) if details else None))
        db.commit()
        results.append({"event": name, "result": result, "at": occurred.isoformat(), "details": details})
        if result == "success": execution.current_state = name
        if result == "failed": execution.status = "failed"; execution.failure = str(details)
        db.commit()
    def succeeded(name):
        return db.query(ReplayEvent).join(ReplayExecution, ReplayEvent.execution_id == ReplayExecution.id).filter(
            ReplayExecution.incident_id == incident.id, ReplayEvent.event == name,
            ReplayEvent.result == "success").first() is not None
    def skip(name):
        event(name, "skipped", {"reason": "already completed in a prior attempt"})
    route = None
    try:
        if not succeeded("UNASSIGNED"):
            event("UNASSIGNED", "success", {"assignment": "none"})
        else: skip("UNASSIGNED")
        if incident.status == IncidentStatus.ACTIVE:
            accepted = GuardianResponseService.create_response(incident.id, guardian.id, "ACCEPTED", estimated_arrival=5,
                response_lat=guardian.current_lat, response_lng=guardian.current_lng, notes="Synthetic replay", db=db)
            event("ACCEPTED", "success", {"assignment_at": accepted.response_time.isoformat(), "guardian_id": guardian.id})
        elif incident.status == IncidentStatus.IN_PROGRESS and incident.assigned_guardian_id == guardian.id:
            skip("ACCEPTED")
        else:
            raise ValueError("Incident is not in a resumable accepted state for this guardian")
        # Share the authenticated location route's validated persistence operation;
        # synthetic mode enforces assignment and deliberately does not publish events.
        if not succeeded("MOVING"):
            guardian, _ = apply_guardian_location(guardian, 27.701, 85.331, db, synthetic=True)
            event("MOVING", "success", {"latitude": guardian.current_lat, "longitude": guardian.current_lng,
                "last_location_update": guardian.last_location_update.isoformat() if guardian.last_location_update else None})
        else: skip("MOVING")
        route_error = None
        try:
            route = road_route(guardian.current_lat, guardian.current_lng, incident.latitude, incident.longitude)
        except Exception as exc:
            route = None
            route_error = str(exc)
        event("ROUTING", "success" if route else "unavailable", {"source": "OSRM demo", "route_available": bool(route),
            "failure": route_error, "checked_at": datetime.utcnow().isoformat()})
        if not succeeded("ARRIVED"):
            arrived = GuardianResponseService.create_response(incident.id, guardian.id, "ARRIVED", response_lat=guardian.current_lat,
                response_lng=guardian.current_lng, notes="Synthetic replay", db=db)
            event("ARRIVED", "success", {"arrival_at": arrived.actual_arrival.isoformat() if arrived.actual_arrival else None})
        else: skip("ARRIVED")
        if not succeeded("CLOSED"):
            closed = GuardianResponseService.create_response(incident.id, guardian.id, "COMPLETED", response_lat=guardian.current_lat,
                response_lng=guardian.current_lng, notes="Synthetic replay", db=db)
            event("CLOSED", "success", {"closed_at": closed.response_time.isoformat()})
        else: skip("CLOSED")
        execution.status = "completed"; execution.completed_at = datetime.utcnow(); execution.current_state = "CLOSED"; db.commit()
    except Exception as exc:
        db.rollback(); execution = db.query(ReplayExecution).filter_by(id=execution.id).one()
        event("FAILURE", "failed", {"reason": str(exc), "stage": execution.current_state})
    return {"execution_id": execution.id, "status": execution.status, "events": results,
            "history": [{"event": e.event, "result": e.result, "at": e.occurred_at.isoformat(), "details": e.details} for e in db.query(ReplayEvent).filter_by(execution_id=execution.id).order_by(ReplayEvent.id).all()],
            "route": {"source": "OSRM demo" if route else "unavailable", "result": "available" if route else "unavailable"},
            "last_location_update": guardian.last_location_update.isoformat() if guardian.last_location_update else None}


def cleanup(db: Session):
    """Atomically remove only replay-owned fixture data and retain execution history."""
    require_isolated_database(db)
    incident_ids, guardian_ids, user_ids = [], [], []
    execution_ids = []
    try:
        incidents, guardians = fixtures(db)
        incident_ids = [item.id for item in incidents]
        guardian_ids = [item.id for item in guardians]
        user_ids = [item.user_id for item in guardians]
        execution_ids = [item.id for item in db.query(ReplayExecution).filter(
            ReplayExecution.incident_id.in_(incident_ids)).all()] if incident_ids else []
        if incident_ids:
            response_query = db.query(GuardianResponse).filter(GuardianResponse.incident_id.in_(incident_ids))
            if guardian_ids:
                response_query = response_query.filter(GuardianResponse.guardian_id.in_(guardian_ids))
            response_query.delete(synchronize_session=False)
            db.query(Incident).filter(Incident.id.in_(incident_ids), Incident.source == "SIMULATION",
                Incident.external_id.like("SIM-%"), Incident.description == "Synthetic replay fixture").delete(synchronize_session=False)
        if guardian_ids:
            db.query(Guardian).filter(Guardian.id.in_(guardian_ids),
                Guardian.certificate_photo_path == "SIMULATION", Guardian.certificate_type == "Simulation").delete(synchronize_session=False)
        if user_ids:
            db.query(User).filter(User.id.in_(user_ids), User.email.like("replay-%@example.invalid")).delete(synchronize_session=False)
        if execution_ids:
            db.query(ReplayExecution).filter(ReplayExecution.id.in_(execution_ids)).update(
                {"cleanup_status": "fixtures_removed"}, synchronize_session=False)
        db.commit()
        return {"cleaned": True, "status": "fixtures_removed", "incidents_removed": len(incident_ids),
                "guardians_removed": len(guardian_ids)}
    except Exception:
        db.rollback()
        # Cleanup is transactional. Record failure in a fresh transaction without
        # replacing the original replay outcome or deleting event history.
        if execution_ids:
            try:
                db.query(ReplayExecution).filter(ReplayExecution.id.in_(execution_ids)).update(
                    {"cleanup_status": "failed"}, synchronize_session=False)
                for execution_id in execution_ids:
                    db.add(ReplayEvent(execution_id=execution_id, event="CLEANUP", result="failed",
                        occurred_at=datetime.utcnow(), details=json.dumps({"reason": "cleanup transaction rolled back"})))
                db.commit()
            except Exception:
                db.rollback()
        return {"cleaned": False, "status": "failed", "detail": "Cleanup failed; database changes were rolled back."}
