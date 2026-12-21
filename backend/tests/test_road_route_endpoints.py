from unittest import TestCase

from services.routing import clear_cache, road_route_diagnostics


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
