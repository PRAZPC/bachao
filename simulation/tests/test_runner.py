import unittest
from collections import Counter
from pathlib import Path
from typing import NamedTuple

from simulation.agents import (
    Citizen,
    Guardian,
    IncidentReport,
    Location,
    Membership,
    Organization,
)
from simulation.contracts.events import read_run
from simulation.dispatch import Candidate, FifoNearestPolicy
from simulation.integration.engine import run_scenario
from simulation.runner import (
    AvailabilityChange,
    Observation,
    ResponseStage,
    ResponseTiming,
    RunResult,
    run_simulation,
)
from simulation.scheduler import HeapScheduler, Time

ORIGIN = Location(0, 0)
MEDICAL = frozenset({"Medical"})
REPORTER = Citizen("reporter")


def report(incident_id, time=0, location=ORIGIN, category="Medical"):
    return REPORTER.report(incident_id, time, location, category)


def guardian(guardian_id, location=ORIGIN, *, categories=MEDICAL, **options):
    return Guardian(guardian_id, location, categories, **options)


class TraceEntry(NamedTuple):
    observation: Observation
    time: Time
    report: IncidentReport
    candidate: Candidate | None
    stage: ResponseStage | None


def selections(trace, observation=Observation.ACCEPTED):
    return [
        (entry.report.incident_id, entry.candidate.guardian_id, entry.time)
        for entry in trace
        if entry.observation is observation and entry.candidate is not None
    ]


class ResponseSimulationTests(unittest.TestCase):
    def run_case(
        self, reports, guardians=(), *, horizon=10, organizations=(), **options
    ):
        trace = []

        def record(*event):
            trace.append(TraceEntry(*event))

        result = run_simulation(
            reports,
            guardians,
            horizon=horizon,
            organizations=organizations,
            event_sink=record,
            **options,
        )
        self.check_lifecycle(trace, result, horizon, organizations)
        return trace, result

    def check_lifecycle(
        self, trace: list[TraceEntry], result: RunResult, horizon: Time, organizations
    ) -> None:
        previous_state = {
            Observation.REPORTED: {None},
            Observation.RECOMMENDED: {Observation.REPORTED, Observation.DECLINED},
            Observation.ACCEPTED: {Observation.RECOMMENDED},
            Observation.DECLINED: {Observation.RECOMMENDED},
            Observation.ARRIVED: {Observation.ACCEPTED},
            Observation.RESOLVED: {Observation.ARRIVED},
            Observation.RELEASED: {Observation.RESOLVED},
        }
        time = 0
        states = {}
        reservations = {}
        occupied_guardians = set()
        org_capacity = {org.organization_id: org.capacity for org in organizations}
        org_in_use = Counter()
        pending_at_horizon = set()
        unfinished_at_horizon = set()
        for kind, now, incident, candidate, stage in trace:
            incident_id = incident.incident_id
            self.assertLessEqual(time, now)
            self.assertLessEqual(now, horizon)
            time = now
            if kind in previous_state:
                self.assertIn(states.get(incident_id), previous_state[kind])
                states[incident_id] = kind

            if kind is Observation.REPORTED:
                self.assertEqual(now, incident.reported_at)
            elif kind is Observation.RECOMMENDED:
                self.assertIsNotNone(candidate)
                self.assertNotIn(candidate.guardian_id, occupied_guardians)
                self.assertNotIn(incident_id, reservations)
                self.assertIs(stage, ResponseStage.RESERVED)
                occupied_guardians.add(candidate.guardian_id)
                reservations[incident_id] = candidate
                if candidate.organization_id is not None:
                    org_in_use[candidate.organization_id] += 1
                    self.assertLessEqual(
                        org_in_use[candidate.organization_id],
                        org_capacity[candidate.organization_id],
                    )
            elif kind in {Observation.DECLINED, Observation.RELEASED}:
                self.assertEqual(reservations.pop(incident_id), candidate)
                occupied_guardians.remove(candidate.guardian_id)
                if candidate.organization_id is not None:
                    org_in_use[candidate.organization_id] -= 1
            elif kind in {
                Observation.ACCEPTED,
                Observation.ARRIVED,
                Observation.RESOLVED,
            }:
                self.assertEqual(reservations[incident_id], candidate)
            elif kind is Observation.NO_ELIGIBLE_GUARDIAN:
                self.assertIn(
                    states[incident_id], {Observation.REPORTED, Observation.DECLINED}
                )
                self.assertIsNone(candidate)
            elif kind is Observation.PENDING_AT_HORIZON:
                self.assertEqual(now, horizon)
                self.assertNotIn(incident_id, pending_at_horizon)
                pending_at_horizon.add(incident_id)
            elif kind is Observation.UNFINISHED_AT_HORIZON:
                self.assertEqual(now, horizon)
                self.assertEqual(reservations[incident_id], candidate)
                expected_stage = {
                    Observation.ACCEPTED: ResponseStage.TRAVELLING,
                    Observation.ARRIVED: ResponseStage.SERVICING,
                }[states[incident_id]]
                self.assertIs(stage, expected_stage)
                self.assertNotIn(incident_id, unfinished_at_horizon)
                unfinished_at_horizon.add(incident_id)

        self.assertEqual(
            pending_at_horizon, {item.incident_id for item in result.pending}
        )
        self.assertEqual(
            unfinished_at_horizon,
            {item.report.incident_id for item in result.unfinished},
        )
        self.assertEqual(unfinished_at_horizon, reservations.keys())
        released = {key for key, kind in states.items() if kind is Observation.RELEASED}
        self.assertEqual(
            set(states), released | pending_at_horizon | unfinished_at_horizon
        )

    def test_simultaneous_incidents_compete_in_incident_id_order(self):
        trace, result = self.run_case([report("b"), report("a")], [guardian("g")])

        self.assertEqual(selections(trace), [("a", "g", 0)])
        self.assertEqual([item.incident_id for item in result.pending], ["b"])
        self.assertEqual([item.report.incident_id for item in result.unfinished], ["a"])

    def test_busy_nearest_guardian_is_excluded(self):
        trace, _ = self.run_case(
            [report("a"), report("b", 1)],
            [guardian("near"), guardian("far", Location(0, 0.001))],
        )

        self.assertEqual(selections(trace), [("a", "near", 0), ("b", "far", 1)])

    def test_unavailable_roster_preserves_all_reports_without_duplicate_wait_notices(
        self,
    ):
        trace, result = self.run_case(
            [report("a"), report("b", 3)],
            [guardian("off-duty", available=False)],
        )

        self.assertEqual(selections(trace, Observation.RECOMMENDED), [])
        self.assertEqual([item.incident_id for item in result.pending], ["a", "b"])
        self.assertEqual(
            [
                entry.report.incident_id
                for entry in trace
                if entry.observation is Observation.NO_ELIGIBLE_GUARDIAN
            ],
            ["a", "b"],
        )

    def test_release_redispatches_waiting_report_automatically(self):
        trace, result = self.run_case(
            [report("a"), report("b", 1)],
            [guardian("g")],
            timing=ResponseTiming(service_seconds=3),
        )

        self.assertEqual(selections(trace), [("a", "g", 0), ("b", "g", 3)])
        self.assertEqual(
            selections(trace, Observation.RELEASED), [("a", "g", 3), ("b", "g", 6)]
        )
        self.assertEqual(result, RunResult((), ()))

    def test_decline_releases_organization_capacity_for_another_guardian(self):
        membership = (Membership("org"),)
        trace, _ = self.run_case(
            [report("a"), report("b")],
            [
                guardian("a-declines", accept_probability=0, memberships=membership),
                guardian("b-accepts", memberships=membership),
            ],
            organizations=[Organization("org", MEDICAL, capacity=1)],
        )

        self.assertEqual(
            selections(trace, Observation.DECLINED), [("a", "a-declines", 0)]
        )
        self.assertEqual(selections(trace), [("a", "b-accepts", 0)])

    def test_all_declines_stop_retries_even_when_another_report_arrives(self):
        trace, result = self.run_case(
            [report("a"), report("b", 2)],
            [
                guardian("g2", accept_probability=0),
                guardian("g1", accept_probability=0),
            ],
            scheduler_factory=lambda: HeapScheduler(max_events_per_timestamp=20),
        )

        expected = [("a", "g1", 0), ("a", "g2", 0), ("b", "g1", 2), ("b", "g2", 2)]
        self.assertEqual(selections(trace, Observation.RECOMMENDED), expected)
        self.assertEqual(selections(trace, Observation.DECLINED), expected)
        self.assertEqual([item.incident_id for item in result.pending], ["a", "b"])

    def test_declined_guardian_can_retry_after_returning_to_duty(self):
        trace, _ = self.run_case(
            [report("a")],
            [guardian("g", accept_probability=0.8)],
            seed=0,
            availability_changes=[
                AvailabilityChange(2, "g", False),
                AvailabilityChange(3, "g", True),
            ],
        )

        self.assertEqual(selections(trace, Observation.DECLINED), [("a", "g", 0)])
        self.assertEqual(selections(trace), [("a", "g", 3)])

    def test_nearest_guardian_uses_geographic_distance_across_antimeridian(self):
        trace, _ = self.run_case(
            [report("a", location=Location(0, 179.999))],
            [
                guardian("a-farther", Location(0, 179.995)),
                guardian("z-nearer", Location(0, -179.999)),
            ],
        )

        self.assertEqual(selections(trace), [("a", "z-nearer", 0)])

    def test_equal_distance_breaks_ties_by_guardian_then_organization_id(self):
        affiliations = (Membership("org-b"), Membership("org-a"))
        trace, _ = self.run_case(
            [report("a")],
            [
                guardian("b", Location(0, -0.001)),
                guardian("a", Location(0, 0.001), memberships=affiliations),
            ],
            organizations=[
                Organization("org-b", MEDICAL, 1),
                Organization("org-a", MEDICAL, 1),
            ],
        )

        accepted = next(
            entry for entry in trace if entry.observation is Observation.ACCEPTED
        )
        self.assertEqual(accepted.candidate.guardian_id, "a")
        self.assertEqual(accepted.candidate.organization_id, "org-a")

    def test_fifo_prefers_original_report_time_over_incident_id(self):
        trace, _ = self.run_case(
            [report("a-new", 2), report("z-old", 1)],
            [guardian("g", available=False)],
            availability_changes=[AvailabilityChange(3, "g", True)],
            timing=ResponseTiming(service_seconds=1),
        )

        self.assertEqual(selections(trace), [("z-old", "g", 3), ("a-new", "g", 4)])

    def test_guardian_skill_organization_category_and_membership_all_gate_selection(
        self,
    ):
        organizations = [
            Organization("medical", MEDICAL, 2),
            Organization("fire", frozenset({"Fire"}), 2),
            Organization("closed", MEDICAL, 0),
        ]
        trace, _ = self.run_case(
            [report("a")],
            [
                guardian("wrong-skill", categories=frozenset({"Fire"})),
                guardian("wrong-org", memberships=(Membership("fire"),)),
                guardian(
                    "inactive", memberships=(Membership("medical", active=False),)
                ),
                guardian(
                    "denied", memberships=(Membership("medical", can_respond=False),)
                ),
                guardian("zero-capacity", memberships=(Membership("closed"),)),
                guardian("own-report", citizen_id=REPORTER.citizen_id),
                guardian(
                    "eligible", Location(0, 0.001), memberships=(Membership("medical"),)
                ),
            ],
            organizations=organizations,
        )

        self.assertEqual(selections(trace), [("a", "eligible", 0)])

    def test_simultaneous_assignments_stay_within_org_and_guardian_capacity(self):
        affiliation = (Membership("shared"),)
        trace, result = self.run_case(
            [report("c"), report("b"), report("a")],
            [
                guardian("g1", memberships=affiliation),
                guardian("g2", memberships=affiliation),
                guardian("g3", memberships=affiliation),
            ],
            organizations=[Organization("shared", MEDICAL, 2)],
            timing=ResponseTiming(service_seconds=2),
        )

        self.assertEqual(
            selections(trace), [("a", "g1", 0), ("b", "g2", 0), ("c", "g1", 2)]
        )
        self.assertEqual(result, RunResult((), ()))

    def test_off_duty_busy_guardian_finishes_response_before_becoming_eligible_again(
        self,
    ):
        trace, _ = self.run_case(
            [report("a"), report("b", 1)],
            [guardian("g")],
            timing=ResponseTiming(service_seconds=3),
            availability_changes=[
                AvailabilityChange(1, "g", False),
                AvailabilityChange(5, "g", True),
            ],
        )

        self.assertEqual(
            selections(trace, Observation.RELEASED), [("a", "g", 3), ("b", "g", 8)]
        )
        self.assertEqual(selections(trace), [("a", "g", 0), ("b", "g", 5)])

    def test_repeatable_seed_and_no_mutable_state_between_runs(self):
        reports = [report(f"report-{index}", index) for index in range(8)]
        guardians = [
            guardian("g1", accept_probability=0.5),
            guardian("g2", accept_probability=0.5),
        ]
        options = {"timing": ResponseTiming(service_seconds=1)}

        first = self.run_case(reports, guardians, seed=7, **options)
        self.assertTrue(selections(first[0], Observation.ACCEPTED))
        self.assertTrue(selections(first[0], Observation.DECLINED))
        self.assertNotEqual(
            first, self.run_case(reports, guardians, seed=23, **options)
        )
        self.assertEqual(first, self.run_case(reports, guardians, seed=7, **options))

    def test_horizon_accounts_for_pending_travelling_and_servicing_reports(self):
        trace, result = self.run_case(
            [
                report("travelling", location=Location(0, 0.01)),
                report("pending", 1),
                report("servicing", category="Fire"),
                report("future", 6),
            ],
            [guardian("medical"), guardian("fire", categories=frozenset({"Fire"}))],
            horizon=5,
            timing=ResponseTiming(speed_m_per_s=100, service_seconds=10),
        )

        self.assertEqual([item.incident_id for item in result.pending], ["pending"])
        self.assertEqual(
            [(item.report.incident_id, item.stage) for item in result.unfinished],
            [
                ("servicing", ResponseStage.SERVICING),
                ("travelling", ResponseStage.TRAVELLING),
            ],
        )
        self.assertNotIn("future", {entry.report.incident_id for entry in trace})

    def test_shared_output_distinguishes_travel_and_service_at_the_cutoff(self):
        manifest_path = (
            Path(__file__).resolve().parents[1]
            / "scenarios"
            / "example"
            / "manifest.json"
        )
        scenario, manifest, _ = read_run(manifest_path)

        for cutoff, stage in ((2, "travelling"), (3, "servicing")):
            with self.subTest(cutoff=cutoff):
                records = run_scenario(
                    scenario | {"horizon_s": cutoff}, manifest | {"horizon_s": cutoff}
                )
                pending_b, pending_c, unfinished = records[-3:]
                self.assertEqual(
                    [
                        (event["type"], event["incident_id"], event["time_s"])
                        for event in (pending_b, pending_c)
                    ],
                    [
                        ("pending_at_horizon", "incident-b", cutoff),
                        ("pending_at_horizon", "incident-c", cutoff),
                    ],
                )
                self.assertEqual(unfinished["type"], "unfinished_at_horizon")
                self.assertEqual(unfinished["time_s"], cutoff)
                self.assertEqual(unfinished["incident_id"], "incident-a")
                self.assertEqual(unfinished["guardian_id"], "guardian-b")
                self.assertEqual(unfinished["organization_id"], "org-medical")
                self.assertEqual(unfinished["payload"], {"stage": stage})
                arrivals = [
                    event["time_s"]
                    for event in records
                    if event["type"] == "guardian_arrived"
                ]
                self.assertEqual(arrivals, [3] if cutoff == 3 else [])

    def test_complete_lifecycle_preserves_report_and_reuses_location_at_horizon(self):
        submitted = REPORTER.report(
            "a",
            2,
            Location(0, 0.001),
            "Medical",
            subtype="medical.cardiac_arrest",
            location_accuracy_m=12,
            location_age_s=5,
            description="Synthetic report",
        )
        trace, result = self.run_case(
            [submitted, report("b", 9, submitted.location)],
            [guardian("g")],
            horizon=9,
            timing=ResponseTiming(speed_m_per_s=40, service_seconds=4),
        )

        lifecycle = [
            (event.observation, event.time)
            for event in trace
            if event.report.incident_id == "a"
        ]
        self.assertEqual(
            lifecycle,
            [
                (Observation.REPORTED, 2),
                (Observation.RECOMMENDED, 2),
                (Observation.ACCEPTED, 2),
                (Observation.ARRIVED, 5),
                (Observation.RESOLVED, 9),
                (Observation.RELEASED, 9),
            ],
        )
        self.assertEqual(trace[0].report, submitted)
        self.assertEqual(
            [entry.observation for entry in trace if entry.time == 9],
            [
                Observation.RESOLVED,
                Observation.RELEASED,
                Observation.REPORTED,
                Observation.RECOMMENDED,
                Observation.ACCEPTED,
                Observation.ARRIVED,
                Observation.UNFINISHED_AT_HORIZON,
            ],
        )
        self.assertEqual(result.pending, ())
        self.assertEqual(result.unfinished[0].candidate.distance_m, 0)

    def test_zero_duration_lifecycle_can_finish_at_the_inclusive_horizon(self):
        trace, result = self.run_case(
            [report("a", 4)],
            [guardian("g")],
            horizon=4,
            timing=ResponseTiming(service_seconds=0),
        )

        self.assertEqual(selections(trace, Observation.RELEASED), [("a", "g", 4)])
        self.assertEqual(result, RunResult((), ()))

    def test_alternative_policy_can_reorder_pending_reports(self):
        class ReversePolicy(FifoNearestPolicy):
            def order_pending(self, reports):
                return reversed(super().order_pending(reports))

        trace, _ = self.run_case(
            [report("a"), report("b")],
            [guardian("g")],
            policy=ReversePolicy(),
        )

        self.assertEqual(selections(trace), [("b", "g", 0)])

    def test_policy_cannot_assign_an_ineligible_guardian(self):
        class InvalidPolicy(FifoNearestPolicy):
            def select_guardian(self, report, candidates):
                return Candidate("off-duty", None, 0)

        with self.assertRaisesRegex(ValueError, "ineligible"):
            self.run_case(
                [report("a")],
                [guardian("g"), guardian("off-duty", available=False)],
                policy=InvalidPolicy(),
            )

    def test_policy_cannot_assign_a_guardian_through_an_ineligible_organization(self):
        class InvalidPolicy(FifoNearestPolicy):
            def select_guardian(self, report, candidates):
                return Candidate(
                    candidates[0].guardian_id, "fire", candidates[0].distance_m
                )

        with self.assertRaisesRegex(ValueError, "ineligible"):
            self.run_case(
                [report("a")],
                [
                    guardian(
                        "g", memberships=(Membership("medical"), Membership("fire"))
                    )
                ],
                organizations=[
                    Organization("medical", MEDICAL, 1),
                    Organization("fire", frozenset({"Fire"}), 1),
                ],
                policy=InvalidPolicy(),
            )

    def test_duplicate_incident_ids_are_rejected_before_submission(self):
        trace = []
        with self.assertRaisesRegex(ValueError, "Duplicate incident ID"):
            run_simulation(
                [report("a"), report("a", 2)],
                [],
                horizon=10,
                event_sink=lambda *event: trace.append(event),
            )
        self.assertEqual(trace, [])
