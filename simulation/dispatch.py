"""Dispatcher decisions over eligible responders supplied by the runner."""

from collections.abc import Iterable
from dataclasses import dataclass
from typing import Protocol

from .agents import IncidentReport
from .scheduler import Time


@dataclass(frozen=True, slots=True)
class Candidate:
    guardian_id: str
    organization_id: str | None
    distance_m: float


class DispatchPolicy(Protocol):
    def order_pending(
        self, reports: tuple[IncidentReport, ...]
    ) -> Iterable[IncidentReport]:
        """Return each pending report once in dispatch order."""
        ...

    def select_guardian(
        self, report: IncidentReport, candidates: tuple[Candidate, ...]
    ) -> Candidate:
        """Select one of the eligible candidates in a nonempty tuple."""
        ...


def report_order(report: IncidentReport) -> tuple[Time, str]:
    return report.reported_at, report.incident_id


class FifoNearestPolicy:
    """Prefer the oldest report and the closest eligible responder to it."""

    def order_pending(
        self, reports: tuple[IncidentReport, ...]
    ) -> list[IncidentReport]:
        return sorted(reports, key=report_order)

    def select_guardian(
        self, report: IncidentReport, candidates: tuple[Candidate, ...]
    ) -> Candidate:
        return min(
            candidates,
            key=lambda candidate: (
                candidate.distance_m,
                candidate.guardian_id,
                candidate.organization_id or "",
            ),
        )
