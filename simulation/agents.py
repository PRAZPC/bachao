"""In-memory inputs and decisions for the synthetic agents."""

from dataclasses import dataclass
from math import asin, cos, radians, remainder, sin, sqrt
from random import Random

from .scheduler import Time


@dataclass(frozen=True, slots=True)
class Location:
    latitude: float
    longitude: float

    def __post_init__(self) -> None:
        if not (-90 <= self.latitude <= 90 and -180 <= self.longitude <= 180):
            raise ValueError("Location requires valid latitude and longitude")

    def distance_to(self, other: "Location") -> float:
        """Return great-circle distance in metres using a spherical Earth."""
        latitude_delta = radians(other.latitude - self.latitude)
        longitude_delta = radians(remainder(other.longitude - self.longitude, 360))
        if self.latitude == other.latitude and (
            longitude_delta == 0 or abs(self.latitude) == 90
        ):
            return 0.0
        latitude_factor = cos(radians(self.latitude)) * cos(radians(other.latitude))
        haversine = (
            sin(latitude_delta / 2) ** 2
            + latitude_factor * sin(longitude_delta / 2) ** 2
        )
        return 2 * 6_371_000 * asin(sqrt(min(1.0, haversine)))


@dataclass(frozen=True, slots=True)
class IncidentReport:
    incident_id: str
    reporter_id: str
    reported_at: Time
    location: Location
    category: str
    subtype: str | None = None
    description: str | None = None
    location_accuracy_m: float | None = None
    location_age_s: int | None = None


@dataclass(frozen=True, slots=True)
class Citizen:
    citizen_id: str

    def report(
        self,
        incident_id: str,
        reported_at: Time,
        location: Location,
        category: str,
        *,
        subtype: str | None = None,
        description: str | None = None,
        location_accuracy_m: float | None = None,
        location_age_s: int | None = None,
    ) -> IncidentReport:
        """Create a report for the runner to submit at the stated virtual time."""
        return IncidentReport(
            incident_id=incident_id,
            reporter_id=self.citizen_id,
            reported_at=reported_at,
            location=location,
            category=category,
            subtype=subtype,
            description=description,
            location_accuracy_m=location_accuracy_m,
            location_age_s=location_age_s,
        )


@dataclass(frozen=True, slots=True)
class Organization:
    organization_id: str
    categories: frozenset[str]
    capacity: int

    def __post_init__(self) -> None:
        if type(self.capacity) is not int or self.capacity < 0:
            raise ValueError("Organization capacity must be a non-negative integer")


@dataclass(frozen=True, slots=True)
class Membership:
    organization_id: str
    active: bool = True
    can_respond: bool = True


@dataclass(frozen=True, slots=True)
class Guardian:
    guardian_id: str
    location: Location
    categories: frozenset[str]
    memberships: tuple[Membership, ...] = ()
    available: bool = True
    accept_probability: float = 1.0
    citizen_id: str | None = None

    def __post_init__(self) -> None:
        if not 0 <= self.accept_probability <= 1:
            raise ValueError("Guardian acceptance probability must be between 0 and 1")

    def accepts(self, random: Random) -> bool:
        if self.accept_probability in (0, 1):
            return self.accept_probability == 1
        return random.random() < self.accept_probability
