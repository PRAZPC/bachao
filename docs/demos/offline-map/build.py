"""Prepare a bounded OpenStreetMap extract and build the offline map study."""

import argparse
import gzip
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
STARTER = (85.269, 27.669, 85.371, 27.742)
REGION = (85.303, 27.699, 85.320, 27.712)
MAIN_ROADS = {"primary", "secondary", "tertiary"}
FOOTWAYS = {"pedestrian", "footway", "steps", "path"}
LANDMARK_LIMIT = 50


def contains(bounds, point):
    west, south, east, north = bounds
    x, y = point
    return west <= x <= east and south <= y <= north


def clip_segment(start, end, bounds):
    """Clip a line to the stored rectangle using parametric line intervals."""
    x, y = start
    dx, dy = end[0] - x, end[1] - y
    west, south, east, north = bounds
    low, high = 0.0, 1.0
    for p, q in ((-dx, x - west), (dx, east - x), (-dy, y - south), (dy, north - y)):
        if p == 0:
            if q < 0:
                return None
        elif p < 0:
            low = max(low, q / p)
        else:
            high = min(high, q / p)
        if low > high:
            return None
    return [
        [round(x + fraction * dx, 5), round(y + fraction * dy, 5)]
        for fraction in (low, high)
    ]


def clip_line(points, bounds):
    current = []
    for start, end in zip(points, points[1:]):
        segment = clip_segment(start, end, bounds)
        if segment is None:
            if current:
                yield current
                current = []
        elif segment[0] != segment[1]:
            if current and current[-1] == segment[0]:
                current.append(segment[1])
            else:
                if current:
                    yield current
                current = segment
    if current:
        yield current


def map_pack(snapshot, name, bounds, overview):
    lines = []
    places = {}
    for element in snapshot["elements"]:
        tags = element.get("tags", {})
        if "geometry" in element:
            highway = tags.get("highway")
            if tags.get("waterway") == "river":
                kind = "water"
            elif highway in MAIN_ROADS:
                kind = "main"
            elif overview:
                continue
            else:
                kind = "foot" if highway in FOOTWAYS else "local"
            coordinates = [(point["lon"], point["lat"]) for point in element["geometry"]]
            for part in clip_line(coordinates, bounds):
                lines.append({"kind": kind, "points": part})
            continue

        name_tag = (tags.get("name:en") or tags.get("name") or "").strip()
        location = element.get("center", element)
        if not name_tag or "lon" not in location or "lat" not in location:
            continue
        point = [round(location["lon"], 5), round(location["lat"], 5)]
        if contains(bounds, point):
            key = (name_tag.casefold(), *point)
            notable = tags.get("tourism") in {"museum", "viewpoint"} or "historic" in tags
            places[key] = (notable, {"name": name_tag, "point": point})

    ordered = sorted(places.values(), key=lambda place: (not place[0], place[1]["name"].casefold()))
    subset = ordered[:LANDMARK_LIMIT] if overview else ordered
    visible = sorted((place for _, place in subset), key=lambda place: place["name"].casefold())
    return {
        "version": 1,
        "name": name,
        "bounds": bounds,
        "attribution": "© OpenStreetMap contributors",
        "license": "ODbL-1.0",
        "licenseUrl": "https://opendatacommons.org/licenses/odbl/1-0/",
        "source": "https://www.openstreetmap.org/copyright",
        "snapshot": snapshot["osm3s"]["timestamp_osm_base"],
        "lines": lines,
        "places": visible,
    }


def extract(source):
    snapshot = json.loads(source.read_text(encoding="utf-8"))
    for filename, name, bounds, overview in (
        ("starter.json", "Kathmandu overview", STARTER, True),
        ("region.json", "Central Kathmandu street detail", REGION, False),
    ):
        pack = map_pack(snapshot, name, bounds, overview)
        if not pack["places"] or not pack["lines"]:
            raise ValueError(f"{filename} would have no landmarks or linework")
        # Keep one feature per line for inspection without inflating coordinate data.
        fields = []
        for key, value in pack.items():
            encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
            if key in ("lines", "places"):
                encoded = "[\n" + ",\n".join(
                    json.dumps(item, ensure_ascii=False, separators=(",", ":"))
                    for item in value
                ) + "\n]"
            fields.append(f'"{key}":{encoded}')
        (DATA / filename).write_bytes(("{\n" + ",\n".join(fields) + "\n}\n").encode("utf-8"))


def tile_count(bounds, zoom):
    """Count intersecting XYZ tiles for the sample Nepal rectangles."""
    count = 2 ** zoom
    west, south, east, north = bounds

    def x(longitude):
        return math.floor((longitude + 180) / 360 * count)

    def y(latitude):
        return math.floor((1 - math.asinh(math.tan(math.radians(latitude))) / math.pi) / 2 * count)

    return (x(east) - x(west) + 1) * (y(south) - y(north) + 1)


def build(output):
    starter = json.loads((DATA / "starter.json").read_text(encoding="utf-8"))
    region = (DATA / "region.json").read_bytes()
    template = (ROOT / "map.html").read_text(encoding="utf-8")
    code = (ROOT / "map.js").read_text(encoding="utf-8")
    embedded = json.dumps(starter, ensure_ascii=False, separators=(",", ":"))
    embedded = embedded.replace("<", r"\u003c")
    html = template.replace("/* STARTER_DATA */", embedded).replace("/* MAP_CODE */", code)
    output.mkdir(parents=True, exist_ok=True)
    for filename, payload in (("index.html", html.encode("utf-8")), ("regional-pack.json", region)):
        (output / filename).write_bytes(payload)
        print(f"{filename}: {len(payload):,} bytes, {len(gzip.compress(payload, mtime=0)):,} gzip bytes")
    for name, bounds, levels in (
        ("Overview", STARTER, range(11, 14)),
        ("Street detail", REGION, range(14, 17)),
    ):
        counts = ", ".join(f"z{zoom}: {tile_count(bounds, zoom)}" for zoom in levels)
        print(f"{name} candidate XYZ tile counts ({counts})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subcommands = parser.add_subparsers(dest="command", required=True)
    build_parser = subcommands.add_parser("build", help="Build without network access")
    build_parser.add_argument("output", type=Path)
    extract_parser = subcommands.add_parser("extract", help="Convert a saved Overpass response")
    extract_parser.add_argument("snapshot", type=Path)
    args = parser.parse_args()
    if args.command == "build":
        build(args.output)
    else:
        extract(args.snapshot)


if __name__ == "__main__":
    main()
