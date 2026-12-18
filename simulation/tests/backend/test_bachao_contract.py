"""Compatibility checks against the real Bachao models in an isolated process."""

import json
import os
import unittest
from pathlib import Path
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from simulation.contracts.events import read_run
from simulation.contracts.scenario import CATEGORIES
from simulation.integration.bachao import GUARDIAN_RESPONSES, sos_payload
from simulation.scenarios.generate import SUBTYPES

with patch.dict(os.environ, {"DATABASE_URL": "sqlite://"}):
    from core.database import Base
    from model.ability_models import (
        OrganizationAbilityOverride,
        OrganizationRole,
        OrganizationType,
        RoleAbility,
        TypeAbility,
    )
    from model.database_models import (
        Incident,
        IncidentStatus,
        IncidentType,
        Organization,
        OrganizationMember,
        OrganizationStage,
        User,
    )
    from model.sos import SOSRequest
    from services.ability_service import (
        acting_membership,
        alert_targets,
        validate_params,
    )
    from services.incident_service import GuardianResponseService
    from services.sub_types import normalize_sub_type


EXAMPLE = (
    Path(__file__).resolve().parents[2] / "scenarios" / "example" / "manifest.json"
)


class BachaoContractTests(unittest.TestCase):
    def test_generator_subtype_samples_match_the_live_bachao_taxonomy(self):
        self.assertEqual(set(SUBTYPES), {category.value for category in IncidentType})
        for category, kinds in SUBTYPES.items():
            for kind in kinds:
                with self.subTest(category=category, kind=kind):
                    self.assertEqual(normalize_sub_type(kind), kind)

    def test_example_payloads_validate_with_actual_sos_request_and_taxonomy(self):
        _, _, events = read_run(EXAMPLE)
        self.assertEqual(set(CATEGORIES), {kind.value for kind in IncidentType})
        for event in events:
            if event["type"] != "report_created":
                continue
            with self.subTest(incident=event["incident_id"]):
                request = SOSRequest.model_validate(sos_payload(event))
                self.assertEqual(
                    IncidentType(request.type).value, event["payload"]["category"]
                )
                self.assertEqual(normalize_sub_type(request.sub_type), request.sub_type)
                self.assertEqual(request.request_id, sos_payload(event)["request_id"])

    def test_response_actions_are_distinct_from_persisted_incident_statuses(self):
        self.assertEqual(
            set(GUARDIAN_RESPONSES.values()),
            set(GuardianResponseService.VALID_RESPONSES),
        )
        self.assertEqual(
            {status.value for status in IncidentStatus},
            {"active", "in_progress", "resolved", "cancelled"},
        )
        self.assertEqual(
            Incident.__table__.c.status.type.enums,
            [status.name for status in IncidentStatus],
        )
        self.assertTrue(
            set(GUARDIAN_RESPONSES).isdisjoint(
                status.value for status in IncidentStatus
            )
        )

    def test_actual_organization_membership_and_ability_intersection(self):
        scenario, _, _ = read_run(EXAMPLE)
        supported = scenario["organizations"][0]["categories"]
        params = validate_params("receive_alerts", {"incident_types": supported})
        self.assertEqual(params["incident_types"], supported)

        database = create_engine("sqlite://")
        self.addCleanup(database.dispose)
        Base.metadata.create_all(database)
        with Session(database) as session:
            users = [
                User(
                    name=f"Synthetic {index}",
                    age=30,
                    phone_number=f"fixture-{index}",
                    email=f"fixture-{index}@example.invalid",
                )
                for index in range(3)
            ]
            org_type = OrganizationType(name="synthetic-type")
            role = OrganizationRole(name="synthetic-member")
            session.add_all([*users, org_type, role])
            session.flush()

            org = Organization(
                name="Synthetic organization",
                organization_type=org_type.name,
                owner_id=users[0].id,
                document_path="fixture",
                stage=OrganizationStage.APPROVED,
            )
            session.add(org)
            session.add_all(
                [
                    TypeAbility(
                        type_id=org_type.id,
                        ability_key="receive_alerts",
                        params_json=json.dumps(params),
                    ),
                    RoleAbility(role_id=role.id, ability_key="receive_alerts"),
                ]
            )
            session.flush()
            session.add_all(
                [
                    OrganizationMember(
                        organization_id=org.id,
                        user_id=users[0].id,
                        role=role.name,
                        is_active=True,
                    ),
                    OrganizationMember(
                        organization_id=org.id,
                        user_id=users[1].id,
                        role=role.name,
                        is_active=False,
                    ),
                    OrganizationMember(
                        organization_id=org.id,
                        user_id=users[2].id,
                        role="ungranted",
                        is_active=True,
                    ),
                ]
            )
            session.flush()

            self.assertEqual(alert_targets("Medical", session), [(org, [users[0].id])])
            self.assertEqual(alert_targets("Fire", session), [])
            self.assertEqual(
                acting_membership(users[0].id, session),
                (org, {"receive_alerts": params}),
            )
            self.assertIsNone(acting_membership(users[1].id, session))
            self.assertIsNone(acting_membership(users[2].id, session))

            org.stage = OrganizationStage.VERIFIED
            session.flush()
            self.assertEqual(alert_targets("Medical", session), [])
            org.stage = OrganizationStage.APPROVED
            session.add(
                OrganizationAbilityOverride(
                    organization_id=org.id, ability_key="receive_alerts", granted=False
                )
            )
            session.flush()
            self.assertEqual(alert_targets("Medical", session), [])
