"""Road route between a guardian and an alert, from the public OSRM demo server.

Development use only: the demo server has no guarantees and a usage policy. Before deployment switch to a
keyed free-tier provider and check its terms. The positions go to that third party.

- Uses urllib only (the backend has no HTTP client library), with a short timeout.
- Never raises: any failure (offline, timeout, bad answer) returns None and the caller keeps its straight-line estimate.
- Cached: the guardian position is rounded to about 100 m, so a moving guardian does not cause a request on every poll.
  A failed lookup is remembered for a few seconds so a dead server does not slow every status check.
- The path is thinned to at most MAX_POINTS points. The travel time is the server's driving estimate (no traffic).
"""
import http.client
import json
import logging
import math
import time
import urllib.request
from dataclasses import dataclass
from threading import Lock
from typing import Optional

from services.guardian_tracking import distance_m

logger = logging.getLogger("bachao.routing")

OSRM_URL = "https://router.project-osrm.org/route/v1/driving"
TIMEOUT_S = 4
CACHE_OK_S = 30
CACHE_FAIL_S = 10
CACHE_MAX = 200
MAX_POINTS = 150
MAX_ENDPOINT_OFFSET_M = 350

_cache = {}
_cache_lock = Lock()
_now = time.monotonic


def clear_cache() -> None:
    with _cache_lock:
        _cache.clear()


def _num(value) -> bool:
    try:
        return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)
    except OverflowError:
        return False


def _valid(lat, lng) -> bool:
    return _num(lat) and _num(lng) and abs(lat) <= 90 and abs(lng) <= 180


def _http_json(url: str, timeout: float):
    request = urllib.request.Request(url, headers={"User-Agent": "Bachao-dev/1.0", "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read(2_000_000).decode("utf-8"))


def thin(points: list, max_points: int = MAX_POINTS) -> list:
    """At most max_points points; the first and the last are always kept."""
    n = len(points)
    if n <= max_points:
        return list(points)
    step = int(math.ceil((n - 1) / float(max_points - 2)))
    out = points[::step]
    if out[-1] != points[-1]:
        out.append(points[-1])
    return out


def parse_osrm(body) -> Optional[dict]:
    """The OSRM answer as {points, distance_m, minutes}, or None when it holds no usable route."""
    if not isinstance(body, dict) or body.get("code") != "Ok":
        return None
    routes = body.get("routes")
    if not isinstance(routes, list) or not routes or not isinstance(routes[0], dict):
        return None
    route = routes[0]
    distance, duration = route.get("distance"), route.get("duration")
    geometry = route.get("geometry")
    coords = geometry.get("coordinates") if isinstance(geometry, dict) else None
    if not _num(distance) or not _num(duration) or distance < 0 or duration < 0 or not isinstance(coords, list):
        return None
    points = []
    for c in coords:
        if isinstance(c, (list, tuple)) and len(c) >= 2 and _valid(c[1], c[0]):
            points.append([round(float(c[1]), 5), round(float(c[0]), 5)])
    if len(points) < 2 or all(point == points[0] for point in points):
        return None
    return {
        "points": thin(points),
        "distance_m": int(round(distance)),
        "minutes": max(1, int(math.ceil(duration / 60.0))),
    }


@dataclass(frozen=True)
class RouteDiagnostic:
    route: Optional[dict] = None
    category: Optional[str] = None
    message: Optional[str] = None


def _matches_endpoints(route: dict, lat1: float, lng1: float, lat2: float, lng2: float) -> bool:
    first, last = route["points"][0], route["points"][-1]
    return (
        distance_m(lat1, lng1, *first) <= MAX_ENDPOINT_OFFSET_M
        and distance_m(lat2, lng2, *last) <= MAX_ENDPOINT_OFFSET_M
    )


def road_route_diagnostics(lat1, lng1, lat2, lng2, fetch_json=None) -> RouteDiagnostic:
    """Return a route or a safe, cacheable diagnostic without the provider's raw response."""
    if not (_valid(lat1, lng1) and _valid(lat2, lng2)):
        return RouteDiagnostic(category="unavailable", message="The route coordinates are invalid.")
    key = (round(lat1, 3), round(lng1, 3), round(lat2, 4), round(lng2, 4))
    with _cache_lock:
        hit = _cache.get(key)
        if hit is not None and hit[0] > _now():
            cached = hit[1]
            if cached.route is None or _matches_endpoints(cached.route, lat1, lng1, lat2, lng2):
                return cached
    url = "%s/%.5f,%.5f;%.5f,%.5f?overview=full&geometries=geojson&steps=false" % (OSRM_URL, lng1, lat1, lng2, lat2)
    try:
        body = (fetch_json or _http_json)(url, TIMEOUT_S)
    except (json.JSONDecodeError, UnicodeError):
        result = RouteDiagnostic(category="malformed_response", message="OSRM returned invalid JSON.")
    except (OSError, http.client.HTTPException) as exc:
        if isinstance(exc, TimeoutError) or isinstance(getattr(exc, "reason", None), TimeoutError):
            result = RouteDiagnostic(category="timeout", message="OSRM did not respond within the routing timeout.")
        else:
            result = RouteDiagnostic(category="provider_error", message="The OSRM request failed.")
    else:
        route = parse_osrm(body)
        code = body.get("code") if isinstance(body, dict) else None
        if route is not None:
            result = RouteDiagnostic(route=route) if _matches_endpoints(route, lat1, lng1, lat2, lng2) else RouteDiagnostic(
                category="unavailable", message="The road route did not reach the requested positions.",
            )
        elif code in ("NoRoute", "NoSegment"):
            result = RouteDiagnostic(category="unavailable", message="OSRM found no route for these positions.")
        elif isinstance(code, str) and code != "Ok":
            result = RouteDiagnostic(category="provider_error", message="OSRM rejected the routing request.")
        else:
            result = RouteDiagnostic(category="malformed_response", message="OSRM returned an unusable route response.")
    with _cache_lock:
        if len(_cache) >= CACHE_MAX:
            _cache.pop(next(iter(_cache)), None)
        _cache[key] = (_now() + (CACHE_OK_S if result.route else CACHE_FAIL_S), result)
    return result


def road_route(lat1, lng1, lat2, lng2, fetch_json=None) -> Optional[dict]:
    """Return the route or keep the existing callers' straight-line fallback."""
    try:
        return road_route_diagnostics(lat1, lng1, lat2, lng2, fetch_json).route
    except Exception:
        logger.warning("road route lookup failed")
        return None
