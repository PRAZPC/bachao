"""Synthetic actors and disposable route harness for the contract replay."""

import json
import os
from collections.abc import Iterator
from contextlib import ExitStack, contextmanager
from dataclasses import dataclass
from secrets import token_urlsafe
from threading import Lock
from unittest.mock import patch

from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from ..contracts.common import Document

_HARNESS_LOCK = Lock()


@dataclass(frozen=True, slots=True)
class ReplayActors:
    reporter_id: int
    guardians: dict[str, tuple[int, int]]


@dataclass(frozen=True, slots=True)
class ReplayFixture:
    client: TestClient
    sessions: sessionmaker[Session]
    prefix: str

    @staticmethod
    def headers(user_id: int) -> dict[str, str]:
        from core.auth import create_access_token

        return {"Authorization": f"Bearer {create_access_token({'sub': str(user_id)})}"}


def _reject_io(*args, **kwargs):
    raise AssertionError("Replay attempted to use an external provider or database")


def _discard_effect(*args, **kwargs):
    return None


@contextmanager
def isolated_routes() -> Iterator[ReplayFixture]:
    """Mount production routers with an owned database and no external transports."""
    with _HARNESS_LOCK, ExitStack() as stack:
        # The guardians router normally creates an upload directory on import.
        # Skip that directory while importing the replay's route definitions.
        make_directory = os.makedirs

        def skip_certificate_directory(path, *args, **kwargs):
            if os.fspath(path) != "uploads/certificates":
                return make_directory(path, *args, **kwargs)
            return None

        with (
            patch.dict(os.environ, {"DATABASE_URL": "sqlite://"}),
            patch.object(os, "makedirs", skip_certificate_directory),
        ):
            from api import guardians, organization_incidents, sos
            from core import database
            from core.config import settings
            from services import routing
            from ws import publish as websocket_publish

        engine = create_engine(
            "sqlite://",
            poolclass=StaticPool,
            connect_args={"check_same_thread": False},
        )
        stack.callback(engine.dispose)
        database.Base.metadata.create_all(engine)
        sessions = sessionmaker(bind=engine)

        def owned_database():
            with sessions() as session:
                yield session

        stack.enter_context(patch.object(database, "SessionLocal", _reject_io))
        stack.enter_context(patch.object(settings, "SECRET_KEY", token_urlsafe(32)))
        stack.enter_context(patch.object(settings, "ALGORITHM", "HS256"))
        for module in (sos, guardians, organization_incidents, websocket_publish):
            stack.enter_context(patch.object(module, "publish", _discard_effect))
        stack.enter_context(patch.object(sos, "notify_organizations", _discard_effect))
        stack.enter_context(patch.object(sos, "reporter_road_route", _discard_effect))
        stack.enter_context(patch.object(routing, "_http_json", _reject_io))

        app = FastAPI()
        prefix = "/api"
        replay_routes = (
            (sos.router, "sos", {"create_sos", "get_sos_status", "mark_sos_safe"}),
            (guardians.router, "guardians", {"respond_to_incident"}),
            (
                organization_incidents.router,
                "organizations",
                {"list_my_incidents", "change_incident_status"},
            ),
        )
        for router, group, names in replay_routes:
            selected = APIRouter()
            selected.routes.extend(
                route for route in router.routes if route.name in names
            )
            app.include_router(selected, prefix=f"{prefix}/{group}")
        app.dependency_overrides[database.get_db] = owned_database
        client = stack.enter_context(TestClient(app, follow_redirects=False))
        yield ReplayFixture(client, sessions, prefix)


def create_user(session: Session, suffix: str, role):
    from model.database_models import User

    user = User(
        name="Simulation fixture",
        phone_number=f"fixture-{suffix}",
        email=f"{suffix}@example.invalid",
        age=30,
        role=role,
    )
    session.add(user)
    session.flush()
    return user


def seed_actors(
    session: Session, scenario: Document, guardian_ids: set[str]
) -> ReplayActors:
    from model.database_models import Guardian, UserRole

    reporter = create_user(session, "report", UserRole.USER)
    scenario_guardians = {row["id"]: row for row in scenario["guardians"]}
    guards = {}
    memberships = []
    for index, guardian_id in enumerate(sorted(guardian_ids), 1):
        row = scenario_guardians[guardian_id]
        user = create_user(session, f"g{index}", UserRole.GUARDIAN)
        guardian = Guardian(
            user_id=user.id,
            certificate_type=", ".join(row["categories"]),
            certificate_photo_path="synthetic-fixture",
            is_approved=True,
            is_available=row["available"],
            current_lat=row["location"]["latitude"],
            current_lng=row["location"]["longitude"],
        )
        session.add(guardian)
        session.flush()
        guards[guardian_id] = (user.id, guardian.id)
        memberships.extend(
            (user.id, membership) for membership in row.get("memberships", ())
        )

    _seed_memberships(session, scenario, reporter.id, memberships)
    return ReplayActors(reporter.id, guards)


def _seed_memberships(
    session: Session, scenario: Document, owner_id: int, memberships: list
) -> None:
    from model.ability_models import (
        OrganizationRole,
        OrganizationType,
        RoleAbility,
        TypeAbility,
    )
    from model.database_models import (
        Organization,
        OrganizationMember,
        OrganizationStage,
    )

    if not memberships:
        return
    role = OrganizationRole(name="fixture-responder")
    session.add(role)
    session.flush()
    session.add(RoleAbility(role_id=role.id, ability_key="receive_alerts"))
    organizations = {}
    ids = {membership["organization_id"] for _, membership in memberships}
    for row in scenario["organizations"]:
        if row["id"] not in ids:
            continue
        organization_type = OrganizationType(name=f"Fixture {row['id']}")
        session.add(organization_type)
        session.flush()
        if row["categories"]:
            session.add(
                TypeAbility(
                    type_id=organization_type.id,
                    ability_key="receive_alerts",
                    params_json=json.dumps({"incident_types": row["categories"]}),
                )
            )
        organization = Organization(
            name="Simulation organization",
            organization_type=organization_type.name,
            owner_id=owner_id,
            document_path="synthetic-fixture",
            stage=OrganizationStage.APPROVED,
        )
        session.add(organization)
        session.flush()
        organizations[row["id"]] = organization.id

    for user_id, membership in memberships:
        session.add(
            OrganizationMember(
                organization_id=organizations[membership["organization_id"]],
                user_id=user_id,
                role=role.name if membership["can_respond"] else "fixture-observer",
                is_active=membership["active"],
            )
        )
