# SMS protocol

Bachao can take an emergency report by SMS when the phone has no data connection. The app writes a short coded text, the phone sends it to a gateway number, and a gateway phone posts it to the backend, which turns it into an incident. This document describes that text and how each side handles it.

It is written from the code. The decoder examples in the next section were run through `backend/sms_decoder_local.py` with a throwaway script (nothing committed). Everything else was read, not run. The last section lists what was not read.

## The text

```text
SMS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]
```

| Field | What it is |
|---|---|
| Prefix | The app sends `SMS`. The backend decoder accepts `SMS` or `SOS`. The whole text is made upper case before it is read, so case does not matter. |
| `TYPE` | One letter: `M` Medical, `P` Police, `F` Fire, `G` General, `N` Natural Disaster, `A` Accident. |
| `GEOHASH` | The position as a geohash: the characters `0-9` and `b-z` without `a`, `i`, `l`, `o`. The app writes 10 characters. The backend needs at least 3 and turns it into the centre of the geohash cell. |
| `ID` | A reference chosen by the phone. The app makes 6 random letters and digits. Optional for the backend, but without it a repeated text cannot be recognised (see Repeated texts). |
| `KIND` | Optional. Two characters, `0-9` or `A-Z`, naming the specific kind of emergency. It always comes after the ID. |

Example: `SMS-M-tudr4et3f9-X9K2Q1-03` is a medical emergency at the position of the geohash, reference `X9K2Q1`, kind `03` (`medical.cardiac_arrest`). Without the kind it is 23 characters, with it 26.

Run through the backend decoder:

| Text | Result |
|---|---|
| `SMS-M-tudr4et3f9-X9K2Q1-03` | Accepted, Medical, kind `medical.cardiac_arrest` |
| `sms-m-tudr4et3f9-x9k2q1` | Accepted (case does not matter), no kind |
| `SOS-P-xyz789` | Accepted, Police, no ID |
| `SMS-M-tudr4et3f9-X9K2Q1-ZZ` | Accepted, kind not in the table, so no kind |
| `SMS-N-tudr4et3f9-X9K2Q1-70` | Accepted, Natural Disaster, kind `disaster.landslide` |
| `HELP-M-v7mz3-X9` | Rejected: wrong prefix |
| `SOS-X-v7mz3-X9` | Rejected: unknown type letter |
| `SOS-M--X9` | Rejected: no geohash |
| `SOS`, `SMS-M-tu` | Rejected: too few parts, geohash under 3 characters |
| `SOS-F-abc123-DEF456` | Rejected: `a` is not a geohash character |

## The kind table

- The table is `SUB_TYPE_CODES` in `backend/services/sub_types.py`: 274 codes, one per emergency kind, written as `type.kind` (for example `fire.house_fire`). The groups are medical (51), police (76), fire (68), guardian (46), disaster (21) and safety (12).
- Codes run `00`, `01` ... `09`, `0A` ... `0Z`, `10` ... up to `7L`, in file order with no gaps. Two characters allow 1296 codes.
- The app keeps a copy in `app/data/subTypeCodes.ts`. A script compared the two during this work: same keys, same codes, all codes unique. The code comments mention a test that keeps them equal, but no test file is committed.
- The rule written in both files: a code is never changed or reused; a new kind gets the next free code.
- An unknown code or no code never rejects a report. The backend stores no kind for it.

## How the app builds the text

The encoder is `app/utils/smsEncoder.ts` (`encodeSMS`).

- It rejects a latitude outside -90..90 or a longitude outside -180..180.
- The type letter comes from `SubEmergencyTypeMap` when the incident data names a sub type (for example `heart` gives `M`, `traffic` gives `P`, `other` gives `G`), otherwise from the main type, otherwise `G`.
- The geohash has 10 characters. The code comment says about 60 cm of accuracy; that was not checked.
- The ID is the one given or 6 random upper-case letters and digits.
- The kind code is looked up from the kind key (such as `medical.heart`) with `getSubTypeCode`; when the key is missing or unknown the kind field is left out.
- It throws `SMSEncodeError` when the text is longer than 320 characters (two joined SMS). A normal text is 23 to 26 characters.
- The send screen `(offline)/sos-preview.tsx` calls `encodeSMS` and opens the phone's SMS app with an `sms:` link. The gateway number comes from `EXPO_PUBLIC_SMS_FORWARDING_RECEIVER`; `getForwardingReceiver` returns `null` unless it is 7 to 15 digits with an optional `+`. The user presses send in their own SMS app.

## How the backend reads it

The route is `POST /api/sms/ingress` (see `api.md`), guarded by the gateway secret. The gateway sends JSON with `body` and `sender`.

1. `services/decoder.py` hands the body to `decode_sms` in `backend/sms_decoder_local.py`. The package `packages/sms-core` is not used here.
2. If the body has lines starting `FROM :` or `FROM:`, that line gives the sender and the other lines are joined with spaces. Otherwise the whole body is the text.
3. The text is trimmed, made upper case and split at `-`. It needs at least 3 parts, the first `SOS` or `SMS`. Extra parts after the fifth are ignored.
4. The type letter must be one of the six; the geohash must be at least 3 characters and use only valid characters. Any failure becomes a `ValueError`, and the route answers 422 "Message is not a valid emergency SMS".
5. The fifth part, if any, goes through `key_for_code`: trimmed, upper-cased and looked up; unknown gives no kind. It is not checked for length.
6. The decoder does not keep the ID. The route stores a note `SMS reference <ID>` on the incident instead, taken from the text with a pattern (the field after the geohash, 2 to 16 letters or digits).
7. The incident is created with the type name, the cell centre as position, source `SMS`, the sender, the note and the kind key (`sub_type`). The route then finds nearby guardians, publishes the WebSocket events, notifies organizations and scores the incident, as for an online report.

The sender stored is the gateway's `sender` field when present, otherwise the `FROM :` line. Only the gateway's `sender` is used to link a registered user, trying the number with and without the country code `977`.

## Repeated texts

A forwarding app may deliver one text twice. Inside one process, under a lock, the route looks for an incident from the last hour with the same source, note, sender, position and type. If it finds one it answers `status: "duplicate"` with the first incident instead of creating another. A text with no ID has no note, so it is never treated as a repeat.

## Where the specification and the code disagree

`packages/sms-core/spec.md` was not changed. Treat the code as final.

| Topic | `spec.md` says | The code does |
|---|---|---|
| Prefix | `SOS` is required | App sends `SMS`; backend accepts `SMS` and `SOS`; `packages/sms-core/decode.py` accepts only `SOS` |
| Geohash | Placeholder, Kathmandu fallback | A real geohash in the app, `encode.ts` and both decoders; a bad geohash is rejected, no fallback was seen |
| Length | 160 characters at most | Both encoders allow 320; neither decoder checks length or coordinate ranges |
| Errors | `SMSDecodeError`, HTTP 400 | Backend decoder raises `ValueError`, the route answers 422 |
| Examples | `SOS-F-abc123-DEF456` and `SOS-N-quick-FLOOD` are valid | Both fail: `a` and `i` are not geohash characters (`SOS-F-abc123-DEF456` was rejected by both decoders and `SOS-N-quick-FLOOD` by `sms-core/decode.py`; the backend decoder uses the same geohash code) |
| ID | 2 to 8 characters, generated if missing | App generates 6; decoders do not check the length; the reference note accepts 2 to 16 |

The package `packages/sms-core` (`decode.py`, `encode.ts`) matches the spec on the kind code, but no file outside the package manifests imports it. Both Bachao and Bachau spellings appear in it.

## Known limits

- There is no gateway code in the repository (I-06): something outside it must post to the ingress route.
- While `debug` is on and no secret is set, the ingress route is open (I-32).
- The repeat lock and rate limiter live in one process.
- The text carries a position and a type, not a name or a description. SMS reporters never see the live screen (I-41).
- Open questions about the spec file itself are in I-05 and I-98.

## Not read

`packages/sms-core` tests (none are committed), the rest of `(offline)/sos-preview.tsx`, `data/emergencyData.ts` (only `getBackendCodeForEmergency`), `model/incident.py` (the class the decoder builds), `services/severity.py` bodies (how a kind changes the score), the Android side of the gateway and anything in `backend/services/sms-ingest/`.
