# Map study data

`starter.json` and `region.json` contain OpenStreetMap-derived vectors and landmark names. Map data © OpenStreetMap contributors, distributed under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The software around the data uses the repository's MIT licence. The JSON files are the complete data used by this prototype. [OpenStreetMap copyright and credit](https://www.openstreetmap.org/copyright)

The captured snapshot metadata reports `2026-07-28T02:16:18Z`. The small [Overpass query](source.overpassql) was run through `overpass.private.coffee`. The extraction script clips line geometry to the two rectangles, rounds coordinates to five decimals and selects named landmark records. It discards contributor and editing metadata and other source tags. The overview emphasizes historic places, museums and viewpoints when choosing up to 50 records. Names reflect the snapshot's tags.

The prototype builds offline from the checked-in JSON. To derive these files from a saved result, pass the response to `python docs/demos/offline-map/build.py extract /path/to/overpass-response.json`. Running the source query again retrieves the service's available data and can change the outputs.
