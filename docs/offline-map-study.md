# Offline maps and on-device guidance study

[Issue #130](https://github.com/PRAZPC/bachao/issues/130) asks what Bachao can show on a first launch in airplane mode. The current Home map loads its renderer and style from remote URLs. This study tries a local map with selected landmarks and an optional neighborhood file. It runs separately from the app and emergency flows. [Current Home map](../frontend/app/apps/expo-app/app/services/homeMapHtml.ts)

## Run the prototype without a connection

From the repository root, with Python 3 and Node.js 22 or newer:

```sh
python docs/demos/offline-map/build.py build tmp/offline-map-study
node --test docs/demos/offline-map/test-map.cjs
```

Open `tmp/offline-map-study/index.html` directly in a browser. The file contains the starter map, drawing code, colors, named landmarks and attribution. It uses the browser's system font and Canvas paths for markers and the north indicator. It loads with an empty cache. Try a landmark search before requesting location. To switch to the detail view, open `regional-pack.json` from the same output directory. You can copy the pack separately before going offline. The prototype keeps the imported pack for the current session.

The dashed boundary marks the stored area. Location is optional. A fix inside coverage shows the estimated position and its accuracy. At the edge, the status explains when uncertainty extends past the boundary. A fix whose center is outside the stored region leaves the map unmarked and reports that it is outside. Unavailable location leaves search and the overview usable. There is no phone-heading estimate; the map is north-up.

## What the two artifacts cost

| | Bundled starter candidate | Optional street-detail candidate |
| --- | --- | --- |
| Area | Kathmandu overview, about 10.0 × 8.1 km | Central Kathmandu, about 1.7 × 1.4 km |
| Bounds, west/south/east/north | 85.269, 27.669, 85.371, 27.742 | 85.303, 27.699, 85.320, 27.712 |
| Contents | Main roads and rivers, 50 searchable named points | Main and local roads, footpaths and rivers, 22 searchable named points |
| Measured bytes | 310,165 standalone HTML, including the renderer and starter data | 121,046 additional JSON bytes, reusing the bundled renderer and style |
| Measured gzip size | 75,324 bytes | 22,201 bytes |
| Candidate XYZ zoom range | z11–13, 15 intersecting tiles | z14–16, 25 intersecting tiles |

The overview is larger in this sample because it covers much more ground and includes the entire renderer. The prototype draws local vectors with fit, 2× and 4× views; it stores no XYZ tiles. The zoom ranges are candidate profiles for a future tile implementation. The tile counts are geometric estimates for these exact rectangles. Measure actual tile bytes, styles, sprites, glyphs, attribution and database overhead separately before choosing a native pack budget. The compressed figures above are measurements of these artifacts and do not predict APK size or installed storage.

The checked-in [data and query](demos/offline-map/data/README.md) are clipped OpenStreetMap vector data from the recorded Overpass snapshot. No public tiles were copied. Retain the data's © OpenStreetMap contributors attribution and ODbL 1.0 terms when redistributing the starter or region. [OpenStreetMap licensing](https://www.openstreetmap.org/copyright) · [Attribution guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)

## Regional downloads and walking directions

A native MapLibre offline pack is a candidate for street-level detail. Bachao currently pins Expo SDK 52 and React Native 0.76.9. The current MapLibre React Native guide lists React Native 0.80 or newer and requires a rebuilt native app for Expo, so a native pack pilot needs an SDK compatibility check and a development build. [MapLibre requirements](https://maplibre.org/maplibre-react-native/docs/setup/getting-started/) · [MapLibre Expo setup](https://maplibre.org/maplibre-react-native/docs/setup/expo/) Its pack manager accepts a style, bounds and zoom range. The pilot should count a download as ready only after the style, tiles, sprite icons and glyphs needed to draw it are present. Show the area, estimated size, download progress and failure state, and allow pack deletion. Test another cold start with the network blocked after clearing the ambient cache without deleting the saved pack. [MapLibre OfflineManager](https://maplibre.org/maplibre-react-native/docs/modules/offline-manager/)

Separate public service policy from the data licence. OpenStreetMap Foundation's raster and vector services prohibit offline prefetching. OpenFreeMap's public-service terms allow limited offline downloads, with a maximum of 3,000 tiles and 50 MB per download and conditions on parallel requests and client identification. For packaged distribution, use self-generated tiles from appropriately licensed data or agree on distribution with the provider. Preserve attribution for both the data and style/source where required. [OSMF raster policy](https://operations.osmfoundation.org/policies/tiles/) · [OSMF vector policy](https://operations.osmfoundation.org/policies/vector/) · [OpenFreeMap terms](https://openfreemap.org/tos/)

Landmark lookup only searches names present in the active file. It is independent of routing. A street drawing has no routing topology, legal access rules, crossing information, barrier handling or update process. The prototype therefore offers orientation and leaves directions unavailable.

The coverage test uses sample route coordinates with both points inside, an outside origin, an outside destination, and an in-bounds origin and destination connected by a line that exits the pack. It rejects malformed routes and distinguishes each out-of-coverage case. These checks measure containment of supplied geometry. A walking pilot still needs an independently verified local pedestrian graph, origin and destination matching, and real sample routes. Apply the coverage check to the full result before offering directions.

## Verification and remaining Android checks

Five fresh desktop Chrome 147 contexts used a 390 × 844 viewport and offline network emulation. A loopback control page loaded before disconnect and failed afterward. All five local map launches drew the starter and opened the regional pack with zero HTTP requests. The tests covered denied/unavailable location and simulated fixes inside, at the uncertainty boundary and outside the region. Searching for `Durbar` found Basantapur Durbar Square in the regional pack; a missing name returned an empty result. An invalid pack left the active region intact. All seven Node checks passed, including the independent candidate-route cases.

Median starter DOM-ready time was **199 ms** (range 132–333 ms). Median regional import time from file selection to the loaded status was **42 ms** (range 23–86 ms). These five samples describe desktop-browser behavior with injected location responses.

ADB found no connected Android handset or emulator. APK size, application storage, native pack persistence and acquisition, true airplane-mode first launch with and without a GPS fix, and Android rendering time remain unmeasured. Use a disposable test build and record the following before picking a production package:

| Run | Record |
| --- | --- |
| Compare the same APK build variant with and without the starter. | Total APK or split APK bytes, device model, Android version, and Settings storage immediately after installing each build. |
| Cold-launch the starter on a fresh install in airplane mode, first with location off and then with a real available fix. | Time to first usable frame across five launches, whether landmarks and attribution render, accuracy radius, and the behavior when the OS has no fix. |
| Install one optional pack online, confirm it is complete, then force-stop and reopen in airplane mode. | Download bytes, available zooms, style, icon and glyph completeness, app-data growth, and whether deleting the pack recovers the space. |
| Repeat at the coverage boundary and beyond it. | Accuracy overlap messaging, blank area outside the map, no misleading marker, and unchanged offline landmark search. |
| Evaluate a pedestrian graph separately. | Local timing, rerouting, and behavior for inside, outside-destination and outside-path cases. Treat geometry-only coverage checks as one gate. |

## Recommendation

Pilot a single bundled, north-up landmark overview in a known area. Keep coverage and accuracy visible and make search work without GPS. Start at onboarding or a dedicated offline-map entry point where availability is explicit. The next decision is whether the small native pack adds enough street detail to justify its measured device storage and download cost. Keep walking guidance behind the separate pedestrian-graph pilot.
