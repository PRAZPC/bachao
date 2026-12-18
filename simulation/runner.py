"""Run the isolated response lifecycle against in-memory inputs."""

from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from enum import Enum, IntEnum, auto
from functools import partial
from math import ceil, isfinite
from random import Random
from typing import Protocol

from .agents import Guardian, IncidentReport, Location, Organization
from .dispatch import Candidate, DispatchPolicy, FifoNearestPolicy, report_order
from .scheduler import HeapScheduler, Scheduler, Time


class _Priority(IntEnum):
    COMPLETION = 0
    AVAILABILITY = 1
    REPORT = 2
    DECISION = 3
    DISPATCH = 4


class Observation(Enum):
    REPORTED = auto()
    RECOMMENDED = auto()
    ACCEPTED = auto()
    DECLINED = auto()
    NO_ELIGIBLE_GUARDIAN = auto()
    ARRIVED = auto()
    RESOLVED = auto()
    RELEASED = auto()
    PENDING_AT_HORIZON = auto()
    UNFINISHED_AT_HORIZON = auto()


class ResponseStage(Enum):
    RESERVED = auto()
    TRAVELLING = auto()
    SERVICING = auto()


class EventSink(Protocol):
    """Observe in-process transitions with immutable values for a future writer."""

    def __call__(
        self,
        observation: Observation,
        time: Time,
        report: IncidentReport,
        candidate: Candidate | None,
        stage: ResponseStage | None,
        /,
    ) -> None: ...


@dataclass(frozen=True, slots=True)
class ResponseTiming:
    speed_m_per_s: float = 10.0
    service_seconds: Time = 60

    def __post_init__(self) -> None:
        if not isfinite(self.speed_m_per_s) or self.speed_m_per_s <= 0:
            raise ValueError("Travel speed must be finite and positive")
        if not isfinite(self.service_seconds) or self.service_seconds < 0:
            raise ValueError("Service duration must be finite and non-negative")

    def travel_seconds(self, distance_m: float) -> int:
        """Round travel up to a whole second. Zero distance takes zero time."""
        return ceil(distance_m / self.speed_m_per_s)


@dataclass(frozen=True, slots=True)
class AvailabilityChange:
    time: Time
    guardian_id: str
    available: bool


@dataclass(frozen=True, slots=True)
class UnfinishedResponse:
    report: IncidentReport
    candidate: Candidate
    stage: ResponseStage


@dataclass(frozen=True, slots=True)
class RunResult:
    pending: tuple[IncidentReport, ...]
    unfinished: tuple[UnfinishedResponse, ...]


@dataclass(slots=True)
class _WaitingReport:
    report: IncidentReport
    declined_at_revision: dict[str, int] = field(default_factory=dict)
    notified_of_wait: bool = False


@dataclass(slots=True)
class _Response:
    waiting: _WaitingReport
    candidate: Candidate
    stage: ResponseStage = ResponseStage.RESERVED

    @property
    def report(self) -> IncidentReport:
        return self.waiting.report


@dataclass(slots=True)
class _GuardianState:
    guardian: Guardian
    location: Location
    on_duty: bool
    availability_revision: int = 0
    response: _Response | None = None


class _Run:
    def __init__(
        self,
        guardians: Iterable[Guardian],
        organizations: Iterable[Organization],
        scheduler: Scheduler,
        timing: ResponseTiming,
        policy: DispatchPolicy,
        event_sink: EventSink | None,
        seed: int,
    ) -> None:
        self._clock = scheduler
        self._timing = timing
        self._policy = policy
        self._event_sink = event_sink
        self._random = Random(seed)
        self._pending: dict[str, _WaitingReport] = {}
        self._dispatch_scheduled = False

        self._organizations: dict[str, Organization] = {}
        for organization in organizations:
            org_id = organization.organization_id
            if org_id in self._organizations:
                raise ValueError(f"Duplicate organization ID {org_id!r}")
            self._organizations[org_id] = organization
        self._org_in_use = dict.fromkeys(self._organizations, 0)

        self._guardians: dict[str, _GuardianState] = {}
        for guardian in sorted(guardians, key=lambda item: item.guardian_id):
            if guardian.guardian_id in self._guardians:
                raise ValueError(f"Duplicate guardian ID {guardian.guardian_id!r}")
            org_ids = [
                membership.organization_id for membership in guardian.memberships
            ]
            if len(set(org_ids)) != len(org_ids):
                raise ValueError(f"Duplicate memberships for {guardian.guardian_id!r}")
            unknown = set(org_ids).difference(self._organizations)
            if unknown:
                raise ValueError(f"Unknown organization IDs {sorted(unknown)}")
            self._guardians[guardian.guardian_id] = _GuardianState(
                guardian, guardian.location, guardian.available
            )

    def run(
        self,
        reports: Iterable[IncidentReport],
        availability_changes: Iterable[AvailabilityChange],
        horizon: Time,
    ) -> RunResult:
        report_ids: set[str] = set()
        for report in sorted(reports, key=report_order):
            if report.incident_id in report_ids:
                raise ValueError(f"Duplicate incident ID {report.incident_id!r}")
            report_ids.add(report.incident_id)
            self._clock.schedule_at(
                report.reported_at,
                partial(self._report, report),
                priority=_Priority.REPORT,
            )

        change_keys: set[tuple[Time, str]] = set()
        for change in availability_changes:
            if change.guardian_id not in self._guardians:
                raise ValueError(f"Unknown guardian ID {change.guardian_id!r}")
            key = change.time, change.guardian_id
            if key in change_keys:
                raise ValueError(f"Multiple availability changes for {key!r}")
            change_keys.add(key)
            self._clock.schedule_at(
                change.time,
                partial(self._set_availability, change),
                priority=_Priority.AVAILABILITY,
            )

        self._clock.run_until(horizon)
        return self._summarize()

    def _emit(
        self,
        observation: Observation,
        report: IncidentReport,
        candidate: Candidate | None = None,
        stage: ResponseStage | None = None,
    ) -> None:
        if self._event_sink is not None:
            self._event_sink(observation, self._clock.now, report, candidate, stage)

    def _report(self, report: IncidentReport) -> None:
        self._pending[report.incident_id] = _WaitingReport(report)
        self._emit(Observation.REPORTED, report)
        self._schedule_dispatch()

    def _set_availability(self, change: AvailabilityChange) -> None:
        state = self._guardians[change.guardian_id]
        was_on_duty = state.on_duty
        state.on_duty = change.available
        if state.on_duty and not was_on_duty and state.response is None:
            state.availability_revision += 1
            self._schedule_dispatch()

    def _schedule_dispatch(self) -> None:
        if self._pending and not self._dispatch_scheduled:
            self._dispatch_scheduled = True
            self._clock.schedule_at(
                self._clock.now, self._dispatch, priority=_Priority.DISPATCH
            )

    def _eligible(self, waiting: _WaitingReport) -> Iterable[Candidate]:
        report = waiting.report
        for state in self._guardians.values():
            guardian = state.guardian
            if (
                not state.on_duty
                or state.response is not None
                or report.category not in guardian.categories
                or report.reporter_id == guardian.citizen_id
                or waiting.declined_at_revision.get(guardian.guardian_id)
                == state.availability_revision
            ):
                continue
            distance = state.location.distance_to(report.location)
            if not guardian.memberships:
                yield Candidate(guardian.guardian_id, None, distance)
                continue
            for membership in guardian.memberships:
                org_id = membership.organization_id
                organization = self._organizations[org_id]
                if (
                    membership.active
                    and membership.can_respond
                    and report.category in organization.categories
                    and self._org_in_use[org_id] < organization.capacity
                ):
                    yield Candidate(guardian.guardian_id, org_id, distance)

    def _dispatch(self) -> None:
        self._dispatch_scheduled = False
        reports = tuple(waiting.report for waiting in self._pending.values())
        ordered = tuple(self._policy.order_pending(reports))
        if len(ordered) != len(reports) or set(ordered) != set(reports):
            raise ValueError(
                "Dispatch policy must order every pending report exactly once"
            )

        for report in ordered:
            waiting = self._pending[report.incident_id]
            candidates = tuple(self._eligible(waiting))
            if not candidates:
                if not waiting.notified_of_wait:
                    waiting.notified_of_wait = True
                    self._emit(Observation.NO_ELIGIBLE_GUARDIAN, report)
                continue

            selection = self._policy.select_guardian(report, candidates)
            choice = next(
                (candidate for candidate in candidates if candidate == selection), None
            )
            if choice is None:
                raise ValueError(
                    "Dispatch policy selected an ineligible guardian or organization"
                )

            state = self._guardians[choice.guardian_id]
            response = _Response(waiting, choice)
            state.response = response
            if choice.organization_id is not None:
                self._org_in_use[choice.organization_id] += 1
            del self._pending[report.incident_id]
            waiting.notified_of_wait = False

            self._emit(Observation.RECOMMENDED, report, choice, response.stage)
            self._clock.schedule_at(
                self._clock.now,
                partial(self._decide, state, response),
                priority=_Priority.DECISION,
            )
            # Decide before considering the next report so a decline frees the
            # remaining eligible guardians to the same FIFO queue.
            return

    def _decide(self, state: _GuardianState, response: _Response) -> None:
        if state.guardian.accepts(self._random):
            response.stage = ResponseStage.TRAVELLING
            travel = self._timing.travel_seconds(response.candidate.distance_m)
            self._emit(
                Observation.ACCEPTED,
                response.report,
                response.candidate,
                response.stage,
            )
            self._clock.schedule_at(
                self._clock.now + travel,
                partial(self._arrive, state, response),
                priority=_Priority.COMPLETION,
            )
        else:
            self._free(state, response)
            response.waiting.declined_at_revision[state.guardian.guardian_id] = (
                state.availability_revision
            )
            self._pending[response.report.incident_id] = response.waiting
            self._emit(Observation.DECLINED, response.report, response.candidate)
        self._schedule_dispatch()

    def _arrive(self, state: _GuardianState, response: _Response) -> None:
        state.location = response.report.location
        response.stage = ResponseStage.SERVICING
        self._emit(
            Observation.ARRIVED, response.report, response.candidate, response.stage
        )
        self._clock.schedule_at(
            self._clock.now + self._timing.service_seconds,
            partial(self._resolve, state, response),
            priority=_Priority.COMPLETION,
        )

    def _resolve(self, state: _GuardianState, response: _Response) -> None:
        self._emit(Observation.RESOLVED, response.report, response.candidate)
        self._free(state, response)
        state.availability_revision += 1
        self._emit(Observation.RELEASED, response.report, response.candidate)
        self._schedule_dispatch()

    def _free(self, state: _GuardianState, response: _Response) -> None:
        assert state.response is response
        org_id = response.candidate.organization_id
        if org_id is not None:
            self._org_in_use[org_id] -= 1
        state.response = None

    def _summarize(self) -> RunResult:
        pending = tuple(
            sorted(
                (waiting.report for waiting in self._pending.values()), key=report_order
            )
        )
        active = [
            response
            for state in self._guardians.values()
            if (response := state.response) is not None
        ]
        unfinished = tuple(
            UnfinishedResponse(response.report, response.candidate, response.stage)
            for response in sorted(active, key=lambda item: report_order(item.report))
        )
        for report in pending:
            self._emit(Observation.PENDING_AT_HORIZON, report)
        for response in unfinished:
            self._emit(
                Observation.UNFINISHED_AT_HORIZON,
                response.report,
                response.candidate,
                response.stage,
            )
        return RunResult(pending, unfinished)


def run_simulation(
    reports: Iterable[IncidentReport],
    guardians: Iterable[Guardian],
    *,
    horizon: Time,
    organizations: Iterable[Organization] = (),
    availability_changes: Iterable[AvailabilityChange] = (),
    timing: ResponseTiming = ResponseTiming(),
    seed: int = 0,
    policy: DispatchPolicy | None = None,
    event_sink: EventSink | None = None,
    scheduler_factory: Callable[[], Scheduler] = HeapScheduler,
) -> RunResult:
    """Execute one run in virtual seconds with fresh state and a fresh RNG."""
    run = _Run(
        guardians,
        organizations,
        scheduler_factory(),
        timing,
        policy if policy is not None else FifoNearestPolicy(),
        event_sink,
        seed,
    )
    return run.run(reports, availability_changes, horizon)
