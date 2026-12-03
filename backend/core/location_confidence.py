"""
Location quality for SOS reports.

The app sends how accurate its position was (accuracy_m) and how old the fix is
(age_s). This module turns that into one confidence level and a suggested search
radius, so the rules live in one place and are easy to tune.

Levels:
  exact        recent and precise: normal dispatch
  approximate  usable but not exact: first-level warning
  unreliable   old or imprecise: second-level alert, search a wide area
  unknown      the sender gave no location details (for example an SMS report)
"""
from typing import Optional

EXACT_MAX_AGE_S = 2 * 60
EXACT_MAX_ACCURACY_M = 100
APPROX_MAX_AGE_S = 30 * 60
APPROX_MAX_ACCURACY_M = 1000

MIN_RADIUS_M = 50
SPEED_M_PER_S = 2          # how far a person might have moved since the fix
MAX_RADIUS_M = 25000

DEFAULT_ACCURACY_M = 1000  # used when only the age is known


def assess_location(accuracy_m: Optional[float], age_s: Optional[float]) -> dict:
    if accuracy_m is None and age_s is None:
        return {"confidence": "unknown", "accuracy_m": None, "age_s": None, "search_radius_m": None}

    accuracy = float(accuracy_m) if accuracy_m is not None else float(DEFAULT_ACCURACY_M)
    age = float(age_s) if age_s is not None else 0.0

    if age <= EXACT_MAX_AGE_S and accuracy <= EXACT_MAX_ACCURACY_M:
        confidence = "exact"
    elif age <= APPROX_MAX_AGE_S and accuracy <= APPROX_MAX_ACCURACY_M:
        confidence = "approximate"
    else:
        confidence = "unreliable"

    radius = int(round(min(MAX_RADIUS_M, max(MIN_RADIUS_M, accuracy) + SPEED_M_PER_S * age)))
    return {
        "confidence": confidence,
        "accuracy_m": round(accuracy, 1),
        "age_s": int(round(age)),
        "search_radius_m": radius,
    }


def location_fields(incident) -> dict:
    """Location quality fields for API and WebSocket output (None for older incidents)."""
    return {
        "location_confidence": getattr(incident, "location_confidence", None),
        "location_accuracy_m": getattr(incident, "location_accuracy_m", None),
        "location_age_s": getattr(incident, "location_age_s", None),
        "search_radius_m": getattr(incident, "search_radius_m", None),
    }
