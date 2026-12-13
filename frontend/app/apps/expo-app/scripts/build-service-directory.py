"""Build the offline directory from Geofabrik's Nepal .osm.pbf extract.

Run with Python and the osmium package. OpenStreetMap data is licensed under
ODbL 1.0. See https://www.openstreetmap.org/copyright.
"""
import argparse
import json
import re
from pathlib import Path

import osmium

CATEGORIES = {
    "hospital": "Hospitals", "clinic": "Hospitals", "police": "Police",
    "pharmacy": "Pharmacy", "fire_station": "Fire",
}
SOURCE = "https://download.geofabrik.de/asia/nepal.html"


class Services(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.places = []

    def add(self, element, kind, latitude, longitude):
        name = (element.tags.get("name:en") or element.tags.get("name") or "").strip()
        category = CATEGORIES.get(element.tags.get("amenity"))
        if not name or not category:
            return
        raw = element.tags.get("contact:phone") or element.tags.get("phone") or ""
        phone = re.sub(r"[\s().-]", "", raw.split(";")[0])
        place = dict(id=f"{kind}/{element.id}", name=name, category=category,
                     latitude=round(latitude, 5), longitude=round(longitude, 5))
        if re.fullmatch(r"\+?[0-9]{7,15}", phone):
            place["phone"] = phone
        if element.tags.get("opening_hours") == "24/7":
            place["alwaysOpen"] = True
        self.places.append(place)

    def node(self, node):
        if node.tags.get("amenity") in CATEGORIES and node.location.valid():
            self.add(node, "node", node.location.lat, node.location.lon)

    def way(self, way):
        if way.tags.get("amenity") not in CATEGORIES:
            return
        coordinates = [(node.lat, node.lon) for node in way.nodes if node.location.valid()]
        if coordinates:
            latitudes, longitudes = zip(*coordinates)
            self.add(way, "way", (min(latitudes) + max(latitudes)) / 2,
                     (min(longitudes) + max(longitudes)) / 2)


def build(source, output):
    with osmium.io.Reader(str(source)) as reader:
        timestamp = reader.header().get("osmosis_replication_timestamp")
    handler = Services()
    handler.apply_file(str(source), locations=True)
    if not handler.places:
        raise ValueError("The source did not contain any named services")
    places = sorted(handler.places, key=lambda place: place["id"])
    data = {"source": SOURCE, "snapshot": timestamp, "license": "ODbL-1.0", "places": places}
    output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(places)} listings from {timestamp}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("extract", type=Path)
    args = parser.parse_args()
    destination = Path(__file__).resolve().parents[1] / "components/services/nepalServicePlaces.json"
    build(args.extract, destination)
