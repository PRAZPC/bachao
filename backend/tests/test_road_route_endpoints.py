from concurrent.futures import ThreadPoolExecutor
from threading import Event
from unittest import TestCase
from unittest.mock import patch

from pydantic import ValidationError

from core.config import Settings
from services import routing
from services.routing import clear_cache, reporter_road_route, road_route_diagnostics


def provider_answer(points):
    return {"code": "Ok", "routes": [{
        "distance": 1250, "duration": 210, "geometry": {"coordinates": points},
    }]}


class RoadRouteEndpointTests(TestCase):
    def setUp(self):
        clear_cache()
        self.addCleanup(clear_cache)

    def test_uses_road_geometry_close_to_both_requested_positions(self):
        result = road_route_diagnostics(27.7, 85.3, 27.71, 85.31, fetch_json=lambda *_: provider_answer([
            [85.3005, 27.7005], [85.307, 27.706], [85.3095, 27.7095],
        ]))
        self.assertIsNone(result.category)
        self.assertEqual(result.route["minutes"], 4)

    def test_uses_the_configured_route_endpoint_for_provider_requests(self):
        configuration = Settings(OSRM_ROUTE_URL="http://osrm:5000/routes/driving/")
        with patch.object(routing, "settings", configuration), patch.object(
            routing, "_http_json", return_value=provider_answer([[85.3, 27.7], [85.31, 27.71]]),
        ) as provider:
            self.assertIsNotNone(road_route_diagnostics(27.7, 85.3, 27.71, 85.31).route)
            provider.assert_called_once_with(
                "http://osrm:5000/routes/driving/85.30000,27.70000;85.31000,27.71000"
                "?overview=full&geometries=geojson&steps=false",
                routing.TIMEOUT_S,
            )

    def test_rejects_route_endpoints_with_an_unsupported_scheme_or_url_parameters(self):
        for url in ("file:///route", "https://osrm/route?key=example", "https://osrm/route#profile",
                    "https://user:password@osrm/route"):
            with self.subTest(url=url), self.assertRaises(ValidationError):
                Settings(OSRM_ROUTE_URL=url)

    def test_rejects_a_route_snapped_to_a_distant_road(self):
        for points in (
            [[85.3, 27.7], [85.31, 27.75]],
            [[85.3, 27.65], [85.31, 27.71]],
            [[85.31, 27.71], [85.31, 27.71]],
        ):
            with self.subTest(points=points):
                clear_cache()
                result = road_route_diagnostics(27.7, 85.3, 27.71, 85.31,
                                                fetch_json=lambda *_: provider_answer(points))
                self.assertIsNone(result.route)


class ReporterRoadRouteTests(TestCase):
    coordinates = (27.7, 85.3, 27.71, 85.31)
    answer = provider_answer([[85.3, 27.7], [85.31, 27.71]])

    def setUp(self):
        clear_cache()
        self.addCleanup(clear_cache)

    def test_cold_polls_return_while_one_provider_call_is_in_progress(self):
        started, release = Event(), Event()

        def provider(*_):
            started.set()
            if not release.wait(timeout=5):
                raise TimeoutError
            return self.answer

        with ThreadPoolExecutor(max_workers=1) as executor:
            with patch.object(routing, "_reporter_route_executor", executor), patch.object(
                routing, "_http_json", side_effect=provider,
            ) as request:
                try:
                    self.assertIsNone(reporter_road_route(*self.coordinates))
                    self.assertTrue(started.wait(timeout=3))
                    # Small position changes within the same bucket reuse the in-flight lookup.
                    self.assertIsNone(reporter_road_route(27.7001, 85.3001, 27.71, 85.31))
                    self.assertEqual(request.call_count, 1)
                finally:
                    release.set()
                    executor.shutdown(wait=True)
                self.assertEqual(request.call_count, 1)
                self.assertEqual(reporter_road_route(*self.coordinates)["minutes"], 4)

    def test_recent_geometry_survives_timeout_only_within_same_bucket_and_grace_period(self):
        with patch.object(routing, "_now", return_value=100) as clock, patch.object(
            routing, "_reporter_route_executor",
        ) as executor:
            initial = road_route_diagnostics(*self.coordinates, fetch_json=lambda *_: self.answer).route
            clock.return_value = 131
            self.assertEqual(reporter_road_route(*self.coordinates), initial)
            refresh, key, coordinates = executor.submit.call_args.args
            with patch.object(routing, "_http_json", side_effect=TimeoutError):
                refresh(key, coordinates)
            clock.return_value = 132
            self.assertEqual(reporter_road_route(*self.coordinates), initial)
            self.assertEqual(executor.submit.call_count, 1)

            # A different destination can never borrow the previous route.
            self.assertIsNone(reporter_road_route(27.7, 85.3, 27.72, 85.32))
            new_refresh, new_key, new_coordinates = executor.submit.call_args.args
            with patch.object(routing, "_http_json", side_effect=TimeoutError):
                new_refresh(new_key, new_coordinates)

            clock.return_value = 191
            self.assertIsNone(reporter_road_route(*self.coordinates))
            # Complete the scheduled refresh before clearing the test state.
            refresh, key, coordinates = executor.submit.call_args.args
            with patch.object(routing, "_http_json", side_effect=TimeoutError):
                refresh(key, coordinates)
