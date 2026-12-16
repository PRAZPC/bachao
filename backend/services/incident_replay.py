"""Staff replay with SQLite-backed ownership and per-stage transactions."""
import json
import logging
import os
import re
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from threading import Event, Thread

from sqlalchemy import or_
from sqlalchemy.orm import Session

from model.database_models import (
    Guardian, GuardianResponse, Incident, IncidentStatus, IncidentType, Organization,
    OrganizationMember, ReplayEvent, ReplayExecution, User, UserRole, VolunteerApplication,
)
from services.guardian_tracking import apply_guardian_location
from services.incident_service import GuardianResponseError, GuardianResponseService
from services.routing import road_route_diagnostics

logger = logging.getLogger(__name__)
SOURCE = "SIMULATION"
DESCRIPTION = "Synthetic replay fixture"
CERTIFICATE = "Simulation"
EMAIL_DOMAIN = "@example.invalid"
MARKER = re.compile(r"(?:[0-9]{20}|[0-9a-f]{32})")
LEASE = timedelta(seconds=60)
HEARTBEAT_SECONDS = 15
MOVING_POSITION = (27.701, 85.331)
RESPONSE_TYPES = ("ACCEPTED", "ARRIVED", "COMPLETED")
RESPONSE_NOTES = "Synthetic replay"


class ReplayError(Exception):
    status_code = 409

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


class ReplayForbidden(ReplayError):
    status_code = 403


class ReplayNotFound(ReplayError):
    status_code = 404


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def require_isolated_database(db: Session) -> None:
    url = db.get_bind().url
    if os.getenv("BACHAO_REPLAY_ENABLED", "").lower() == "true" and url.get_backend_name() == "sqlite" and not url.query:
        if url.database in (None, "", ":memory:"):
            return
        # Check the actual basename too, so a replay-named symlink to bachao.db is rejected.
        if str(url) == os.getenv("BACHAO_REPLAY_DB_URL"):
            if all(re.search(r"(?:^|[-_.])replay(?:$|[-_.])", name.lower())
                   for name in (Path(url.database).name, Path(url.database).resolve().name)):
                return
    raise ReplayForbidden("replay_disabled", "Replay requires an explicitly enabled isolated SQLite database.")


def _marker(value, prefix, suffix=""):
    if not value or not value.startswith(prefix) or not value.endswith(suffix):
        return None
    marker = value.removeprefix(prefix).removesuffix(suffix)
    return marker if MARKER.fullmatch(marker) else None


def _incident_marker(incident):
    if incident.source == SOURCE and incident.description == DESCRIPTION and incident.creator_id is None:
        marker = _marker(incident.external_id, "SIM-")
        if marker and len(marker) == 20:
            try:
                datetime.strptime(marker, "%Y%m%d%H%M%S%f")
            except ValueError:
                return None
        return marker
    return None


def _guardian_marker(guardian):
    user = guardian.user
    if (user and user.role == UserRole.GUARDIAN
            and guardian.certificate_type == CERTIFICATE and guardian.certificate_photo_path == SOURCE):
        return _marker(user.email, "replay-", EMAIL_DOMAIN)
    return None


def guardian_reference(guardian):
    return f"SIM-{_guardian_marker(guardian)}"


@contextmanager
def _write(db):
    # sqlite ignores SELECT FOR UPDATE. Acquire the reserved write lock before reading
    # anything that determines a claim, its mutations, or what cleanup can delete.
    with db.begin():
        db.connection().exec_driver_sql("BEGIN IMMEDIATE")
        yield


def _event(db, execution, name, result, details=None):
    db.add(ReplayEvent(execution_id=execution.id, event=name, result=result,
                       occurred_at=_now(), details=json.dumps(details) if details else None))
    if result == "success":
        execution.current_state = name


def _interrupt(db, execution, reason):
    execution.status = "interrupted"
    execution.failure = reason
    _event(db, execution, "INTERRUPTED", "failed", {"reason": reason})


def _replay_columns(db):
    return {row[1] for row in db.connection().exec_driver_sql("PRAGMA table_info(replay_executions)")}


def _upgrade_schema(db):
    """Upgrade the original PR schema in the opted-in database and preserve its audit rows."""
    if "fixture_reference" in _replay_columns(db):
        return
    connection = db.connection()
    connection.exec_driver_sql("ALTER TABLE replay_executions ADD COLUMN fixture_reference VARCHAR(50)")
    connection.exec_driver_sql("ALTER TABLE replay_executions ADD COLUMN lease_expires_at DATETIME")
    connection.exec_driver_sql("DROP INDEX IF EXISTS uq_replay_active_incident")
    connection.exec_driver_sql("CREATE INDEX ix_replay_executions_fixture_reference ON replay_executions (fixture_reference)")
    connection.exec_driver_sql(
        "CREATE UNIQUE INDEX uq_replay_active_fixture ON replay_executions (fixture_reference) WHERE status = 'running'"
    )
    for attempt in db.query(ReplayExecution):
        if attempt.cleanup_status != "fixtures_removed" and attempt.incident_id and attempt.guardian_id:
            incident = db.get(Incident, attempt.incident_id)
            guardian = db.get(Guardian, attempt.guardian_id)
            marker = _incident_marker(incident) if incident else None
            if marker and len(marker) == 20 and guardian and _guardian_marker(guardian) == marker:
                # The original generator timestamp is independent of the reusable row ID.
                created = datetime.strptime(marker, "%Y%m%d%H%M%S%f")
                if created <= attempt.started_at:
                    attempt.fixture_reference = incident.external_id
        if attempt.status == "running":
            _interrupt(db, attempt, "Interrupted during replay schema upgrade.")


def _fixtures(db):
    incidents = db.query(Incident).filter_by(source=SOURCE, description=DESCRIPTION).order_by(Incident.id.desc()).all()
    guardians = db.query(Guardian).join(User).filter(
        Guardian.certificate_type == CERTIFICATE, Guardian.certificate_photo_path == SOURCE
    ).all()
    return [i for i in incidents if _incident_marker(i)], [g for g in guardians if _guardian_marker(g)]


def fixtures(db: Session):
    require_isolated_database(db)
    if "fixture_reference" not in _replay_columns(db):
        db.rollback()
        with _write(db):
            _upgrade_schema(db)
    return _fixtures(db)


def create_fixtures(db: Session):
    require_isolated_database(db)
    with _write(db):
        _upgrade_schema(db)
        marker = uuid.uuid4().hex
        user = User(phone_number="sim" + marker[:10], email=f"replay-{marker}{EMAIL_DOMAIN}",
                    name="Synthetic Guardian", age=30, role=UserRole.GUARDIAN, is_verified=True)
        db.add(user)
        db.flush()
        guardian = Guardian(user_id=user.id, certificate_type=CERTIFICATE, certificate_photo_path=SOURCE,
                            is_available=True, is_approved=True, current_lat=27.70, current_lng=85.33,
                            last_location_update=_now())
        incident = Incident(external_id=f"SIM-{marker}", type=IncidentType.MEDICAL, latitude=27.71,
                            longitude=85.32, source=SOURCE, status=IncidentStatus.ACTIVE, description=DESCRIPTION)
        db.add_all([guardian, incident])
    return incident, guardian


def _verified_pair(db, incident_id, guardian_id):
    incident, guardian = db.get(Incident, incident_id), db.get(Guardian, guardian_id)
    if incident is None or guardian is None:
        raise ReplayNotFound("fixture_not_found", "Synthetic incident or guardian was not found.")
    marker = _incident_marker(incident)
    if not marker or marker != _guardian_marker(guardian):
        raise ReplayForbidden("fixture_not_owned", "Choose the synthetic guardian created with this replay incident.")
    return incident, guardian


def _responses(db, incident, guardian):
    rows = db.query(GuardianResponse).filter_by(incident_id=incident.id).order_by(GuardianResponse.id).all()
    types = [row.response_type for row in rows]
    stage = len(types)
    expected_state = (IncidentStatus.ACTIVE, IncidentStatus.IN_PROGRESS,
                      IncidentStatus.IN_PROGRESS, IncidentStatus.RESOLVED)
    if (types != list(RESPONSE_TYPES[:stage])
            or any(row.guardian_id != guardian.id or row.notes != RESPONSE_NOTES for row in rows)
            or incident.status != expected_state[stage]
            or incident.assigned_guardian_id != (guardian.id if stage else None)
            or any(row.response_time is None for row in rows)
            or any(row.response_type == "ARRIVED" and row.actual_arrival is None for row in rows)):
        raise ReplayError(
            "invalid_lifecycle",
            "The fixture has inconsistent replay responses or assignment. Check the fixture or create a new scenario.",
        )
    return dict(zip(types, rows))


def _claim(db, incident_id, guardian_id):
    with _write(db):
        _upgrade_schema(db)
        incident, guardian = _verified_pair(db, incident_id, guardian_id)
        previous = db.query(ReplayExecution).filter_by(fixture_reference=incident.external_id).order_by(
            ReplayExecution.retry_count.desc()
        ).first()
        now = _now()
        if previous and previous.status == "completed":
            raise ReplayError("replay_completed", "This fixture already completed replay. Create a new scenario.")
        if previous and previous.status == "running":
            if previous.lease_expires_at and previous.lease_expires_at > now:
                raise ReplayError("replay_running", "A replay is already running for this fixture. Try again later.")
            _interrupt(db, previous, "The previous execution lease expired.")
            db.flush()
        responses = _responses(db, incident, guardian)
        if responses and previous is None and len(_incident_marker(incident)) != 20:
            raise ReplayError("invalid_lifecycle", "This fixture has responses without a replay attempt. Clean up and create a new scenario.")
        execution_id = str(uuid.uuid4())
        execution = ReplayExecution(
            id=execution_id, incident_id=incident_id, guardian_id=guardian_id,
            fixture_reference=incident.external_id, lease_expires_at=now + LEASE,
            retry_count=previous.retry_count + 1 if previous else 0,
            previous_execution_id=previous.id if previous else None,
        )
        db.add(execution)
        _event(db, execution, "UNASSIGNED", "skipped" if responses else "success",
               {"reason": "The guardian was already assigned."} if responses else {"assignment": "none"})
    return execution_id


def _owner(db, execution_id):
    execution = db.get(ReplayExecution, execution_id)
    now = _now()
    if execution.status != "running" or not execution.lease_expires_at or execution.lease_expires_at <= now:
        raise ReplayError("replay_interrupted", "This replay lost its lease. Run the fixture again to recover it.")
    execution.lease_expires_at = now + LEASE
    return execution


@contextmanager
def _owned_stage(db, execution_id):
    with _write(db):
        execution = _owner(db, execution_id)
        incident, guardian = _verified_pair(db, execution.incident_id, execution.guardian_id)
        if incident.external_id != execution.fixture_reference:
            raise ReplayError("fixture_replaced", "The replay fixture changed. Refresh the dashboard.")
        yield execution, incident, guardian
        execution.lease_expires_at = _now() + LEASE


def _checkpoint(db, execution, name, details, *, reconciled=False):
    previous = reconciled and db.query(ReplayEvent.id).join(ReplayExecution).filter(
        ReplayExecution.fixture_reference == execution.fixture_reference,
        ReplayEvent.event == name, ReplayEvent.result == "success",
    ).first()
    if reconciled:
        details["reconciled"] = True
    _event(db, execution, name, "skipped" if previous else "success", details)
    execution.current_state = name


def _response(db, execution, incident, guardian, kind):
    previous = _responses(db, incident, guardian).get(kind)
    response = previous
    if response is None:
        try:
            response = GuardianResponseService.create_response(
                incident.id, guardian.id, kind, estimated_arrival=5 if kind == "ACCEPTED" else None,
                response_lat=guardian.current_lat, response_lng=guardian.current_lng,
                notes=RESPONSE_NOTES, db=db, commit=False,
            )
        except GuardianResponseError as exc:
            if exc.status_code in (403, 409):
                raise ReplayError("invalid_lifecycle", "The fixture changed during replay. Refresh the dashboard.") from exc
            raise
    if kind == "ACCEPTED":
        name, details = "ACCEPTED", {"assignment_at": response.response_time.isoformat(), "guardian_id": guardian.id}
    elif kind == "ARRIVED":
        name, details = "ARRIVED", {"arrival_at": response.actual_arrival.isoformat()}
    else:
        name, details = "CLOSED", {"closed_at": response.response_time.isoformat()}
    _checkpoint(db, execution, name, details, reconciled=previous is not None)


def _route_with_heartbeat(bind, execution_id, coordinates):
    if bind.url.database in (None, "", ":memory:"):
        # Connection-local test databases cannot be opened by a separate heartbeat session.
        return road_route_diagnostics(*coordinates)

    stop = Event()

    def renew():
        while not stop.wait(HEARTBEAT_SECONDS):
            try:
                with Session(bind) as db, _write(db):
                    _owner(db, execution_id)
            except ReplayError:
                return
            except Exception:
                logger.exception("Could not renew replay lease %s", execution_id)

    heartbeat = Thread(target=renew, name="replay-lease", daemon=True)
    heartbeat.start()
    try:
        return road_route_diagnostics(*coordinates)
    finally:
        stop.set()
        heartbeat.join()


def replay(db: Session, incident_id: int, guardian_id: int):
    require_isolated_database(db)
    execution_id = _claim(db, incident_id, guardian_id)
    try:
        with _owned_stage(db, execution_id) as (execution, incident, guardian):
            _response(db, execution, incident, guardian, "ACCEPTED")
        with _owned_stage(db, execution_id) as (execution, incident, guardian):
            moved = ((guardian.current_lat, guardian.current_lng) == MOVING_POSITION
                     and guardian.last_location_update is not None)
            if not moved:
                if incident.status != IncidentStatus.IN_PROGRESS:
                    raise ReplayError("invalid_lifecycle", "The closed fixture has no recorded movement.")
                guardian, _ = apply_guardian_location(guardian, *MOVING_POSITION, db, commit=False)
            _checkpoint(db, execution, "MOVING", {
                "latitude": guardian.current_lat, "longitude": guardian.current_lng,
                "last_location_update": guardian.last_location_update.isoformat(),
            }, reconciled=moved)
            position = guardian.current_lat, guardian.current_lng, incident.latitude, incident.longitude
            last_location_update = guardian.last_location_update.isoformat()
        routing = _route_with_heartbeat(db.get_bind(), execution_id, position)
        with _owned_stage(db, execution_id) as (execution, incident, guardian):
            _event(db, execution, "ROUTING", "success" if routing.route else "unavailable", {
                "source": "OSRM demo", "route_available": bool(routing.route),
                "failure_category": routing.category, "failure": routing.message, "checked_at": _now().isoformat(),
            })
        with _owned_stage(db, execution_id) as (execution, incident, guardian):
            _response(db, execution, incident, guardian, "ARRIVED")
        with _owned_stage(db, execution_id) as (execution, incident, guardian):
            _response(db, execution, incident, guardian, "COMPLETED")
            execution.status = "completed"
            execution.completed_at = _now()
    except Exception as exc:
        # Record the failure only while this execution still owns the fixture.
        # The original exception still reaches the API's domain or server error handler.
        try:
            with _write(db):
                execution = _owner(db, execution_id)
                message = str(exc) if isinstance(exc, ReplayError) else "Replay stopped after an unexpected server error."
                execution.status = "failed"
                execution.failure = message
                _event(db, execution, "FAILURE", "failed", {"reason": message, "stage": execution.current_state})
        except ReplayError:
            pass
        except Exception:
            logger.exception("Could not record replay failure for %s", execution_id)
        raise

    rows = db.query(ReplayEvent).filter_by(execution_id=execution_id).order_by(ReplayEvent.id).all()
    history = [event_record(row) for row in rows]
    events = [dict(row, details=json.loads(row["details"]) if row["details"] else None) for row in history]
    return {
        "execution_id": execution_id, "status": "completed", "events": events, "history": history,
        "route": {"source": "OSRM demo" if routing.route else "unavailable",
                  "result": "available" if routing.route else "unavailable"},
        "last_location_update": last_location_update,
    }


def event_record(event):
    return {"event": event.event, "result": event.result,
            "at": event.occurred_at.isoformat(), "details": event.details}


def _check_cleanup_references(db, incidents, guardians):
    incident_ids = {item.id for item in incidents}
    guardian_ids = {item.id for item in guardians}
    user_ids = [item.user_id for item in guardians]
    if db.query(Incident.id).filter(
        ~Incident.id.in_(incident_ids),
        or_(Incident.assigned_guardian_id.in_(guardian_ids), Incident.creator_id.in_(user_ids)),
    ).first():
        raise ReplayError("fixture_in_use", "Other incidents reference a replay account. Cleanup made no changes.")
    for table, column in (
        (Guardian, Guardian.user_id), (Organization, Organization.owner_id),
        (OrganizationMember, OrganizationMember.user_id), (VolunteerApplication, VolunteerApplication.user_id),
    ):
        linked = db.query(table.id).filter(column.in_(user_ids))
        if table is Guardian:
            linked = linked.filter(~Guardian.id.in_(guardian_ids))
        if linked.first():
            raise ReplayError("fixture_in_use", "Other records reference a replay account. Cleanup made no changes.")

    responses = db.query(GuardianResponse).filter(or_(
        GuardianResponse.incident_id.in_(incident_ids), GuardianResponse.guardian_id.in_(guardian_ids),
    ))
    for response in responses:
        if (response.incident_id not in incident_ids or response.guardian_id not in guardian_ids
                or response.notes != RESPONSE_NOTES):
            raise ReplayError("fixture_in_use", "Other guardian responses reference replay fixtures. Cleanup made no changes.")


def cleanup(db: Session):
    """Delete verified fixtures in one transaction and retain the execution audit trail."""
    require_isolated_database(db)
    execution_ids = []
    try:
        with _write(db):
            _upgrade_schema(db)
            incidents, guardians = _fixtures(db)
            incident_ids = [item.id for item in incidents]
            guardian_ids = [item.id for item in guardians]
            user_ids = [item.user_id for item in guardians]
            references = [item.external_id for item in incidents]
            executions = db.query(ReplayExecution).filter(ReplayExecution.fixture_reference.in_(references)).all()
            now = _now()
            for execution in executions:
                if execution.status == "running":
                    if execution.lease_expires_at and execution.lease_expires_at > now:
                        raise ReplayError("replay_running", "Cleanup is blocked by a running replay. Try again later.")
                    _interrupt(db, execution, "The execution lease expired before cleanup.")

            # A marker may have changed or some other data may reference a fixture.
            # Keep both sides intact instead of deleting unrelated rows or breaking references.
            if db.query(ReplayExecution.id).filter_by(status="running").filter(
                ReplayExecution.guardian_id.in_(guardian_ids),
                ~ReplayExecution.fixture_reference.in_(references),
                ReplayExecution.lease_expires_at > now,
            ).first():
                raise ReplayError("fixture_in_use", "A replay guardian is still referenced by another execution.")
            _check_cleanup_references(db, incidents, guardians)
            execution_ids = [execution.id for execution in executions]
            db.query(GuardianResponse).filter(GuardianResponse.incident_id.in_(incident_ids)).delete(synchronize_session=False)
            db.query(Incident).filter(Incident.id.in_(incident_ids)).delete(synchronize_session=False)
            db.query(Guardian).filter(Guardian.id.in_(guardian_ids)).delete(synchronize_session=False)
            db.query(User).filter(User.id.in_(user_ids)).delete(synchronize_session=False)
            for execution in executions:
                execution.cleanup_status = "fixtures_removed"
    except ReplayError:
        raise
    except Exception:
        if execution_ids:
            try:
                with _write(db):
                    failures = db.query(ReplayExecution).filter(
                        ReplayExecution.id.in_(execution_ids), ReplayExecution.cleanup_status != "fixtures_removed"
                    )
                    for execution in failures:
                        execution.cleanup_status = "failed"
                        _event(db, execution, "CLEANUP", "failed", {"reason": "Cleanup transaction rolled back."})
            except Exception:
                logger.exception("Could not record replay cleanup failure")
        raise
    return {"cleaned": True, "status": "fixtures_removed", "incidents_removed": len(incident_ids),
            "guardians_removed": len(guardian_ids)}
