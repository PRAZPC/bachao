# Feature Status

| Feature | State | Evidence |
|---|---|---|
| Backend starts, creates tables, /api/health | verified | HTTP 200 |
| Expo web bundle compiles | verified | "Web Bundled 13547ms (3109 modules)" after `--clear` |
| Splash and guided onboarding (#119) | verified on a physical Android phone running Expo Go and on web | On a Samsung Galaxy S21+ 5G, testing covered the three English screens, translucent cards, swipes, Android Back, Continue, and Get started. Web also checked Skip, reduced motion, and returning sessions. |
| App renders in browser | verified | phone, OTP, document, type and profile screens load (operator-confirmed) |
| Register (phone, OTP, photos, citizen profile) | verified | operator-confirmed in the browser: phone + OTP via /users/verify-phone, photos, citizen step2 and step3, token stored (the two citizenship slots and the emergency contact and blood group fields came later and are not browser-checked) |
| Login (existing number + OTP 123456 via verify-phone) | verified | operator-confirmed: registered number reaches home; unknown number returns to the phone screen; reload on /home stays signed in |
| Logout | verified | operator-confirmed: Profile > Log out lands on sign-up; /home then bounces back to sign-up |
| Phone number normalization | verified | 10 digits, 977+10 and "+977 98-.." resolve to the same user with a token (live check on the restarted backend); 5 digits give 422; /login with letters gives 400; register/step1 gives 409 for both forms; sign-up field cleaning confirmed in the browser (commit a7417e7) |
| Global 401 handler (session.ts, client.ts) | implemented, not exercised | no signed-in screen makes an authenticated call yet; Session.check() handles its own 401; see I-26 |
| Online SOS (at /sos-preview) | verified | operator-confirmed on merged master (2026-12-03): POST /api/sos returned 200 from localhost:8081; the incident stored source APP, type ACCIDENT, accuracy 103 m, confidence approximate, radius 191 m; the test incident was deleted afterwards. The Home SOS flow is a fake prototype (I-30) |
| Offline SMS screens | unverified | see I-04, I-07 |
| SMS gateway to /api/sms/ingress | partly verified | the route, secret check, duplicate rule and size limits are function-tested; one real text from an Android gateway phone was stored as an incident; the in-app SMS fallback is not tested on a device (I-60) |
| Guardian network | partial | guardian alerts screen: accept, arrived, completed and keeping the alert after a reload verified in the browser; decline and location sharing not verified (I-56, I-58); a guardian cannot accept their own alert and the alert lists need an approved guardian record (function-tested on a database copy, not browser-tested); the rest is unverified |
| Live tracking | partial; text only, no map | function-tested, not browser-checked, not tested on a device; see PR G below and I-79 |
| Backend dashboard staff sign-in | verified | operator-confirmed on merged master; the log shows an unauthenticated request answered 303 to /api/staff/login and 200 after sign-in with the dev OTP (d80563b). Figures on the page are real since PR D (I-37); the type list, arrival time and Quick Actions since the section 'Dashboard incident types, arrival time and Quick Actions' (I-75) |
| Backend dashboard sign-out | verified | operator-confirmed (2026-12-03): the Sign out button on the dashboard pages clears the cookie and returns to the sign-in form; the dashboard then asks for sign-in again (I-39) |
| CORS allow-list | verified | login and online SOS work from localhost:8081 after the change (OPTIONS 200, POST 200) |
| WebSocket auth, SMS ingress secret, role check on active incidents, fixed 500 messages | implemented, not tested | merged in PR #6; the organization alerts screen is the first app client of a WebSocket channel (/ws/organizations, browser-checked; the other two channels have no app client); see I-31, I-32 |
| Incident status route (GET /api/sos/{reference}/status) | implemented, verified in the browser for the creator | creator or staff only (the refusal for others was tested only by calling the function on a throwaway DB copy); returns the status and the accepting guardian's name, type, stage and arrival estimate; the sent screen of /sos-preview checks it every 10 s (I-57) |
| Organization onboarding | partial | applying, mid sign-up and the staff stages browser-checked; rejection and rescheduling not browser-checked; the owner's members flow browser-checked (I-66); application details stored and shown to staff, browser-checked (I-67); contact phone and the approved organizations and guardians lists function-tested only (PR E); status screen not browser-checked; see I-61 |
| Organization abilities (staff page, alert targeting, member routes) | function-tested; alert delivery, member list and status change browser-checked | 57 function checks on a database copy (PR #17); alert targeting, the member routes and the status change were then browser-checked through the alerts screen (I-63); the staff edits on the abilities page were not confirmed item by item; nothing on Android; see I-62 |
| Organization alerts screen (`(online)/organization-alerts`) | browser-checked (operator-confirmed) | with an approved Medical Center organization and a member: the screen opens from Home, a new SOS arrives live, the status buttons work, and the change shows on the dashboard and on the reporter's sent screen; abilities route and status change also function-tested on a database copy; nothing on Android; see I-63 |
| Organization members screen (`(online)/organization-members`) | function-tested, mock-tested, type-checked; owner flow, role change and auto-refresh browser-checked (operator-confirmed); plain member's view only confirmed as 'it all works' | the mine route's `can_manage_members` flag function-tested on a database copy (owner, manager, plain member, outsider, unapproved); list, add and remove helpers mock-tested; the owner flow (list, add by phone number, remove with two taps, owner row has no remove button) was browser-checked (operator-confirmed); the plain member's view (no controls) was not checked; role change function-tested, picker mock-tested; role picker and auto-refresh not browser-checked; nothing on Android; see I-66 |
| Volunteer applications | partial | the form sends a real application (details and up to six photos); staff verify, approve or reject on the dashboard; the volunteer sees a status screen; function-tested on the backend (63 checks) and mock-tested in the app (23 checks), type-checked; not browser-checked; approval gives a status only, no alerts (I-71) |
| Incident severity scoring and escalation | implemented; function-tested, not validated, weights and tiers are hand-assigned | PR F below; see I-77 |

Note: the app is a UI prototype. "unverified" mostly means "screen exists, not wired to the backend yet".

Backups: database and file backups exist in `bak/` in the working copy (git-ignored, never committed), for example `bak/post-merge-sanity-check/`. For the current state of master, use `git log origin/master`.

Current UI work is tracked in #104. Splash and onboarding are in #119, with phone sign-in and account setup tracked in #113.

SMS gateway: one real text forwarded by an Android phone over the local network was stored as an incident. The text was typed by hand. The app now refuses to open the SMS fallback when the gateway number is missing or invalid (function-tested number check); the fallback itself is not tested on a device (I-60).

## Screen inventory (read from the code on 2026-12-03)

"Verified" means confirmed by the operator in the browser. "No API calls" means none in the lines read plus a grep count; it is not proof for lines that were not read.

| Screen | What it does | Status | What it needs |
|---|---|---|---|
| `(auth)/sign-up`, `otp-verify`, `document-upload` | phone, OTP, photos, login or register; the document screen has a front and a back slot for the citizenship card (I-15) | sign-up and OTP verified; the two slots are mock-tested and type-checked, not browser-checked; the Offline Ready chip checks the connection (I-07, PR D; the file is `// @ts-nocheck`, so tsc does not check it) | nothing now |
| `(auth)/user-type-select` | picks citizen, guardian, volunteer or organization; only navigates | prototype | pass the choice on to the backend |
| `(profile-forms)/civilian` | submits through `RegistrationDraft` (step 2 and 3), now also sending emergency contact and blood group (I-16) | submit verified earlier; the new fields are mock-tested and type-checked, not browser-checked | nothing now |
| `(profile-forms)/guardian` | creates the account during sign-up, then sends `POST /guardians/register` with a certificate photo | sign-up, application and approval verified in the browser | I-59 |
| `(profile-forms)/organization` | sends the application (name, type, document; creates the owner account if mid sign-up) to `POST /api/organizations/register`, then opens the contact-soon screen; mock-tested, type-checked and browser-checked as the signed-in admin and mid sign-up (operator-confirmed); the optional details are sent too (I-67), and so is the contact phone (type-checked, not browser-checked); the status screen shows the stage and meeting | partly real | browser check of the status screen |
| `(profile-forms)/volunteer-kyc` | sends the application through `submitVolunteerApplication` (mid sign-up it asks for an age and creates the account first); the form needs name, email, phone, license number, specialization and the profile photo, the other photo slots are optional | mock-tested (logic) and type-checked; not browser-checked | browser check (I-71, I-72) |
| `application-submitted`, `v-application-submitted`, `contact-soon` | static confirmation screens with their untrue text removed (PR C); the button on `contact-soon` (organization) opens the organization status screen, 'View Application Details' on `v-application-submitted` (volunteer) opens the volunteer status screen, 'View Status on Profile' on `application-submitted` (guardian) opens the profile, the other buttons go Home | prototype; type-checked only | follow the forms above; the support address on the volunteer screen is unverified (I-72) Update 2026-12-06 (PR H): the Support row with `help@bachau.org` was removed from `v-application-submitted` (type-checked only). |
| `(online)/home` | map, location, emergency cards; Quick SOS and the sub-type cards both open `sos-preview`; the Org alerts, Members and Status items appear only for the people they apply to | card taps verified (76c8f53) | nothing for SOS entry; the map and search are not covered |
| `(online)/sub-emergency` | both handlers open `sos-preview`; no `router.push` to this screen found | probably unreachable | wire it in or retire it |
| `(offline)/emergency-type`, `(offline)/sub-emergency` | pickers; the SOS button now passes the emergency type | type on the SOS button verified (b1524c6) | the Quick SOS buttons no longer pass `general` and the SOS preview screen starts with an empty sub-type (I-78), so when no kind was picked the SMS carries no kind code and the server scores the report by its type only (function-tested for an unknown code; `getSubEmergencyTypeById` returns nothing for `general`) |
| `(offline)/sos-preview` | location, online `POST /sos`, SMS fallback through an `sms:` link; refuses with a clear message when the gateway number is not set | online path verified; SMS fallback not verified on a device | lines 135-214 and 331 onward (numbering before the number check was added) not read yet |
| `(offline)/services` | emergency number list and dialer (`Linking`) | works locally, not verified | not read in detail |
| guardian response flow (accepting an alert) | the fake `guardian_acceptance` prototype is deleted (PR C); the real flow is not built (I-30) | not built | real guardian response flow |
| `(online)/guardian-incidents` | guardian profile check, open alerts every 10 s, accept or decline, arrived, completed, availability, share location; Home shows an Alerts button only for guardians | accept, arrived, completed and reload verified; decline and location sharing not verified | location check on Android; I-58 |
| `(online)/organization-alerts` | members of an approved organization: active incident list (reloaded every 10 s and at once when `/ws/organizations` sends an alert), status buttons limited to what the role and organization allow; Home shows an "Org alerts" item only when `GET /organizations/mine/abilities` says the member can receive alerts | browser-checked (operator-confirmed) | Android not tested; screen is unpolished |
| `(online)/organization-members` | lists the active members of the signed-in user's organization with their roles; the owner, or a member whose role and organization have manage_members, can add a member by phone number and remove one (two taps) and change a member's role; the list refreshes about every 10 s; Home shows a "Members" item only for those people (`GET /organizations/mine` now sends `can_manage_members` once the organization is approved) | function-tested (backend), mock-tested and type-checked (app), owner flow browser-checked (operator-confirmed); role picker, refresh and plain member's view not browser-checked | browser check of those; nothing on Android (I-66) |
| `(online)/organization-status` | the stage of the user's organization application, with rejection reason, meeting and terms where the server sends them; refreshes about every 10 s; Home shows a "Status" item to anyone with an organization | mock-tested (logic) and type-checked; not browser-checked | browser check; nothing on Android (I-61) Update: followed the staff stages live in the browser (operator-confirmed, backend log). |
| `(online)/volunteer-status` | the stage of the user's volunteer application (submitted, verified, approved, rejected) with the rejection reason; refreshes about every 10 s; Home shows a 'Volunteer' item to anyone with a volunteer application | mock-tested (logic) and type-checked; not browser-checked | browser check; an approved volunteer gets a status only (I-71) |
| `(online)/profile` | loads the signed-in user from `GET /users/profile` (name, phone, email, age, role, phone verified, join date) and, for guardians, `GET /guardians/profile` (certificate, status, response counts); Log out clears the cached profile; no editing | browser-checked (operator-confirmed); display helpers function-tested | profile editing needs backend update routes; the backend has no address, emergency contact, blood type or medical fields Emergency contact and blood group rows added (type-checked only); the owner's own photos are not shown (I-70). |
| Backend dashboard (HTML) | staff sign-in and sign-out | real, verified | figures real since PR D, type list, arrival time and Quick Actions links real since the section 'Dashboard incident types, arrival time and Quick Actions'; function-tested, not browser-checked (I-37, I-75); assign-guardian routes untested |

Frontend endpoints in `config/api.config.ts` with no matching backend route (compared by name only):
- SOS: only `POST /sos` exists on the backend; get, location and cancel do not.
- Guardians: the app no longer calls the list route or `/{id}/approve`, which never existed; those unused methods were removed (the backend has `register`, `profile`, `respond/{id}`, `location`, `availability`, `my-alert`, `pending`, `approve/{id}`).
- SMS: only `/sms/ingress` exists; `/sms/emergency` is stale.
- Auth: `/users/register`, `/users/verify-otp` and `/users/refresh` are stale.

## SOS and registration fixes (PR A)

| Change | Status | Checked how |
|---|---|---|
| Retried SOS stored once (request id, I-42) and newest-first incident list (I-48) | implemented | 14 backend and 13 app checks; not browser-checked |
| 'Guardian arrived' on the sent screen (I-57) | implemented | function-tested with a mock; not browser-checked |
| Two citizenship slots (I-15) | implemented | 9 mock checks, type-checked; not browser-checked |
| Emergency contact and blood group stored and shown (I-16) | implemented | 19 backend and 6 draft checks; screens type-checked only |
| User photo routes for the owner and for admins (I-70) | implemented | 17 backend checks; staff template compile-checked, not rendered; admin check stubbed |
| Checks environment | measured | Python 3.14.4, Node 24, pnpm 9.12.0; tsc baseline 0 errors since PR C (was 7, I-43) |

## Volunteer registration (PR B)

| Change | Status | Checked how |
|---|---|---|
| Volunteer applications: tables, `POST /api/volunteers/register`, `GET /api/volunteers/mine`, stages submitted, verified, approved and rejected with an audit trail | implemented | 63 backend checks on a throwaway copy of the database, calling the route functions directly |
| Staff panel 'Volunteer applications in progress' with admin-only document and stage routes | implemented | the same backend checks, which include rendering the staff page through its route function and looking for the panel; not looked at in a browser |
| Volunteer form, service, status screen and Home item | implemented | 23 mock checks of the logic; tsc error count unchanged at 7; not browser-checked |
| `register/step3` answers a wrong photo type with its own 400 (I-69) | fixed | one of the backend checks |

## Retire prototypes and dead code (PR C)

| Change | Status | Checked how |
|---|---|---|
| Deleted the unused starter template `app/(app)/*` and the template folders `components/registration/*` and `components/settings/*` (I-09, I-10, I-43) | done | `tsc --noEmit` exits 0 (was 7 errors); a grep found no import or route string reaching them; not browser-checked |
| Deleted the fake `guardian_acceptance` prototype (I-30, I-68) | done | grep found no caller; the `(online)` layout never listed it; type-checked only |
| Text of `application-submitted`, `v-application-submitted` and `contact-soon` made true; Medical ID star removed from the volunteer form (I-72) | done | type-checked only; not browser-checked |
| Removed `getOfflineSubEmergencyTypes`, the stale `User` fields, the token and retry logs in `client.ts` and the base URL log in `api.config.ts` (I-44, I-12) | done | type-checked only; `SubEmergencyTypeMap` stays because the SMS encoder uses it |
| Unmatched routes now use Expo Router's default screen (I-74) | known side effect | not looked at |

## Dashboard figures, Offline Ready and SMS rate limit (PR D)

| Change | Status | Checked how |
|---|---|---|
| Offline Ready chip on `(auth)/sign-up` checks the connection and opens on press (I-07) | implemented | not type-checked (`// @ts-nocheck` in the file); not browser-checked |
| Staff dashboard: real average response time (created to accepted), guardian counts, SMS versus app shares; fake teams, health bars and trend badges removed; Recent Activity icons fixed (I-37) | implemented | 47 backend checks on a throwaway copy of the database, rendering the page through its route function; not looked at in a browser |
| SMS route `/sms/ingress` has its own rate limit, 600/min and 10000/hour, other routes unchanged (I-36) | implemented | the same 47 checks, calling the middleware directly; not tried with a real gateway phone; counters are per process |
| README SMS examples send the `X-SMS-Secret` header (I-35) | done | read only |
| Incidents-by-type list and Quick Actions on the dashboard were still fake at this point (I-75) | fixed later, see the section 'Dashboard incident types, arrival time and Quick Actions' | read from the code |

## Organization details and live dashboard (PR E)

| Change | Status | Checked how |
|---|---|---|
| Primary contact phone of an organization application is saved (`organizations.contact_phone`, added at start-up) and sent by the form (I-67) | implemented | 19 backend checks on a throwaway copy of the database, including the migration on a table without the column; app type-checked; not browser-checked |
| Staff All Users page lists approved organizations and approved guardians with the details they gave, admins only (I-67) | implemented | the same 19 checks, rendering the page through its route function; not looked at in a browser |
| Staff pages (incoming reports, dashboard overview) reload live on INCIDENT_STATUS_CHANGED through a 5-minute staff token at `/api/backend-dashboard/ws-token` (I-65) | implemented | 10 backend checks (route, token lifetime, real websocket auth with a fake socket, refusals) and a syntax check of the page script; no real websocket connected from a browser; the timed reload stays as the fallback |
| Not in this PR: I-70 (the app showing the owner's own photos), I-73 (photo cleanup for rejected volunteers, since fixed), I-75 (made-up type shares on the dashboard, since fixed) | open | read from the code |

## Incident severity scoring and the SMS emergency kind (PR F)

| Change | Status | Checked how |
|---|---|---|
| Every incident gets a server-side score (0-100) and level: base from the tier of its emergency kind, plus corroboration by other open reports of the same type within 1 km and 30 minutes, plus repeat sends by the same person (never counted as a second witness), plus a waiting bonus worked out at read time only; stored in five new nullable incident columns (sub_type, severity_score, severity_level, severity_reasons, escalated_at) added at start-up by `ensure_severity_columns` | implemented | function-tested: 77 backend checks on a throwaway copy of the database (35-row case table, repeat vs witness, waiting bonus, a scoring failure being swallowed, migration on an old database); not browser-checked |
| Critical incidents (score 80 or more) escalate once: `escalated_at` set, an automatic note added, guardian search widened to 100 km and 15 guardians, `INCIDENT_ESCALATED` published on `/ws/incidents` and `/ws/guardians` | implemented | function-tested in the same 77 checks; no guardian screen listens for the event (I-77) |
| Staff incoming reports page orders open incidents by level then score and shows a badge; `/dispatcher` incidents carry the severity fields; the guardian alert list sorts severity first | implemented | dispatcher list and page ordering function-tested; the app sort is type-checked only (tsc exit 0); not browser-checked |
| All 274 emergency kinds have a tier (A to E) in `backend/services/severity_tiers.py`, the one file to review and tune | implemented, NOT validated | table integrity function-tested (every kind in `emergencyData.ts` has a tier and a code); the tiers were assigned by the author from the kind names by analogy to a five-level hospital triage scheme, with no paramedic or dispatcher review and no dispatch protocol checked |
| The SMS carries the emergency kind as an optional fifth field, `SMS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]`, a fixed two-character code from one `type.kind` table shared by the backend (`services/sub_types.py`) and the app (`data/subTypeCodes.ts`); old messages and unknown codes are still accepted | implemented | 7 TypeScript checks (encode with, without and with an unknown kind; the app table equals the backend table) plus decoder and SMS route checks among the 77; no real SMS from a phone |
| The online SOS sends `sub_type` as `type.kind`; the backend drops a bare or unknown value and scores by type only | implemented | function-tested through the SOS route; `sos-preview.tsx` type-checked only |
| Not in this PR: any outcome report or tuning of the weights, scoring in a background task, a guardian websocket client in the app, validation of the tiers by an emergency professional | open | see I-77 and I-78 |

`tsc --noEmit` exits 0 (baseline 0), but it does not check files that start with `// @ts-nocheck` (for example `(auth)/sign-up.tsx`). The backend and TypeScript test scripts are not committed because the repository has no test folder.

## Live guardian tracking (PR G)

| Change | Status | Checked how |
|---|---|---|
| While a guardian is on the way (alert ACCEPTED), the guardian alerts screen sends the position at the pace the server asks. `POST /api/guardians/location` now answers `next_update_in_s` and `tracking`; the pace comes from the distance to the alert (about 5 s close, up to 60 s far, 60 s when the guardian has barely moved), and a failed send doubles the wait up to 60 s; no hint means 30 s. Sending stops at ARRIVED, COMPLETED or when the alert is gone | implemented; the numbers are engineering assumptions, not tuned on real trips | 29 backend checks on a throwaway database copy (pace rule, range check, 403 for a non-guardian, stop after ARRIVED, a tracking failure not failing the route) and 14 TypeScript checks of the sending loop; no real GPS, no device |
| The route is now a plain function (so it can publish) and refuses positions outside the valid range with 400 | implemented | function-tested |
| Staff get a `GUARDIAN_LOCATION` event on `/ws/incidents` with the position and distance; the incoming reports page shows "Guardian about X away, updated Y ago" for in-progress incidents and updates it in place | implemented | page rendering and the event handler text function-tested; no browser, no real websocket |
| The reporter's status answer gets a rounded distance (steps of 0.05 km) and the age of the position, never coordinates, only while the guardian is on the way and the position is under 5 minutes old; the sent screen banner shows it | implemented | function-tested (no coordinates in the answer, stale and arrived cases); banner text tested in 5 TypeScript checks; `sos-preview.tsx` itself not changed; not looked at on a screen |
| Not in this PR: a map or a moving marker, sending in the background, position history | open | see I-79 |

`tsc --noEmit` exits 0 (baseline 0). The test scripts are not committed because the repository has no test folder.

## SMS kind code in the shared package, README sign-in text and one screen (PR H)

| Change | Status | Checked how |
|---|---|---|
| `packages/sms-core` carries the optional kind code: `encode.ts` takes `kindCode` (two characters, 0-9 or A-Z, normalised to upper case, refused otherwise) and puts it last, after the ID; `decode.py` returns the raw two-character code as `kind_code` (or None). `spec.md` describes the field. The backend still does not import this package (it uses `backend/sms_decoder_local.py`) | implemented | 12 TypeScript checks on the compiled `encode.ts` and 15 Python checks (the sms-core decoder and the backend decoder both read what the encoder wrote; bad and unknown codes give None); no test files are committed; the expo-app `tsc --noEmit` does not cover `packages/` |
| README: every SMS format line, the example and the ingress example show `[-{KIND}]`, a new paragraph explains the kind code, and the Backend Dashboard section, the caveat line and the checklist item now describe the staff sign-in (it was said to be unauthenticated) | implemented | a script checked that every README format line carries the kind code and that no line still says "unauthenticated"; the sign-in text was written from the code, not from a browser; not rendered on GitHub |
| The volunteer confirmation screen no longer shows the Support row with `help@bachau.org` (see I-80) | implemented | type-checked only (`tsc --noEmit` exit 0); not looked at on a screen |
| Not in this PR: `spec.md` still says `SOS` is the only prefix, calls the geohash a placeholder and says 160 characters at most; `backend/services/sms-ingest/README.md` has no format line | open | see I-05 |

`tsc --noEmit` exits 0 (baseline 0). The test scripts are not committed because the repository has no test folder.

## Dashboard incident types, arrival time and Quick Actions

| Change | Status | Checked how |
|---|---|---|
| The 'Incidents by type' list shows the real number of reports for all six types (Medical, Police, Fire, General, Natural Disaster, Accident) with the real share, biggest first, one icon and colour per type; the five made-up rows and their made-up hints are gone (I-75) | implemented | 32 backend checks on a throwaway copy of the database (counts grew by what was added, counts sum to the total, shares equal the rounded real share, order, the page shows the same counts as the data), rendering the page through its route function; not looked at in a browser |
| The Recent incidents table icons and colours compare the real type values ('Medical', 'Police', 'Fire', 'Accident', 'General', otherwise Natural Disaster) | implemented | the same 32 checks, each icon checked inside its own colour box in the rendered page; not browser-checked |
| New line under Average Response Time: 'Alert created to guardian arrived: X.X min (N alerts)', from ARRIVED responses with a recorded arrival time (rows without one are ignored); 'No arrivals yet' when there are none | implemented | the same 32 checks (two arrivals at 10 and 20 minutes gave 15.0 on an empty baseline, an arrival without a time was ignored); worked out at page load, see I-82 |
| Quick Actions: the four buttons that did nothing (Broadcast, Live Map, Export Data, Settings) were replaced by links to the incoming reports and users pages, a Refresh button that reloads the page, and a Sign out button (POST /api/staff/logout) | implemented | the rendered Quick Actions block was checked for exactly these four items and none of the old labels; no button was clicked |
| Not in this change: the Recent Activity block was not re-read; the arrival time is not live-updated; the Report Sources part is unchanged | open | see I-81 and I-82 |

`tsc --noEmit` exits 0 (baseline 0); no TypeScript was changed. The test script is not committed because the repository has no test folder.

## Rejected volunteer photos and the API spec file

| Change | Status | Checked how |
|---|---|---|
| Rejecting a volunteer application in the staff panel deletes its photos from `uploads/volunteer_documents`; the document rows and the audit trail stay, and the staff document route then answers 404 for a deleted photo. Approved applications keep their photos and a reject of one is refused with 409. A missing file or a delete error does not undo the rejection; a stored name cannot point outside the folder (I-73) | implemented for new rejections | 22 backend checks on a throwaway copy of the database, calling the staff stage route and the document route directly (other applications untouched, verified then rejected, empty reason refused with nothing deleted, missing file, name pointing outside the folder, service without a folder keeps the files); not browser-checked |
| `backend/api/api.json` regenerated from the running app: 55 paths instead of 30, with the current volunteer, organization, SOS status, staff sign-in and dashboard routes (I-35) | implemented | 13 checks on a throwaway copy of the database (its paths equal the app's route list, ten named paths present, the written file reads back equal to the spec); nothing in the repository reads the file; see I-83 |
| The ten plain 400 `str(e)` answers in the user and guardian APIs were reviewed and kept (I-33) | reviewed, no code change | all 29 `raise ValueError` sites read; not every path to the ten routes was traced |
| Not in this change: photos of applications rejected earlier stay on disk (I-73); keeping `api.json` in step with the routes (I-83) | open | see I-73 and I-83 |

`tsc --noEmit` exits 0 (baseline 0); no TypeScript was changed. The test scripts are not committed because the repository has no test folder.

## Dead API middleware and debug logs removed

| Change | Status | Checked how |
|---|---|---|
| Deleted `interceptors.ts`, `retry.middleware.ts`, `offline-queue.ts` and `cache.middleware.ts` in `services/api` and their four re-export lines in `services/api/index.ts` (I-12). Nothing used them: a search for their module paths and for their 16 exported names outside those files and `index.ts` found nothing | done | type-checked only (`tsc --noEmit` exit 0); the app was not run; the config file left behind was removed in the next change (I-84) |
| Removed `UserService.logout` (no callers; `Session.logout` does the same) and the leftover `full_name` field in `RegisterRequest` (I-28, I-44) | done | type-checked only |
| Removed the logs that printed the session id and route params (civilian profile screen), the SMS number and text (`sos-preview.tsx`), and map click and found-location positions (`home.tsx`, `sub-emergency.tsx`, `OpenStreetMap.tsx`); plain error logs stay (I-12) | done | type-checked only; each file's line endings were kept (CRLF files stay CRLF) |
| Not in this change: showing the owner's own photos in the app, which needs an authenticated image fetch because `ApiClient` only reads JSON responses (I-70); an own not-found screen (I-74, UI pass); the rest of the console calls (I-12) | open | see I-70, I-74 and I-12 |

`tsc --noEmit` exits 0 (baseline 0). Files that start with `// @ts-nocheck` are not checked by it. No backend code changed and no test script was run: there is no logic here to test.

## Unused middleware config and stale types removed

| Change | Status | Checked how |
|---|---|---|
| Deleted `app/config/middleware.config.ts`, which was written for the four middleware files removed earlier, and its `MIDDLEWARE_CONFIG` export and the stray `// Middleware exports` comment in `services/api/index.ts` (I-84). A search for the module path in quotes, `MIDDLEWARE_CONFIG` and `MiddlewareConfig` outside those files found nothing except the old guide | done | type-checked only (`tsc --noEmit` exit 0); the app was not run |
| Removed the unused types `LoginRequest`, `RegisterRequest`, `AuthResponse` and `VerifyOTPRequest` from `services/api/types.ts` (I-28). A whole-word search outside `types.ts` found no use | done | type-checked only |
| Trimmed `expo-app/docs/api-middleware.md` to the backend middleware sections and the environment variables; the frontend sections described deleted code and linked deleted files | done | text only; the backend examples were NOT compared with `backend/app/main.py` (I-85) |
| Not in this change: showing the owner's own photos in the app (I-70); an own not-found screen (I-74, UI pass); the rest of the console calls (I-12) | open | see I-70, I-74 and I-12 |

`tsc --noEmit` exits 0 (baseline 0). Files that start with `// @ts-nocheck` are not checked by it. No backend code changed and no test script was run: there is no logic here to test.

## Own photos on the profile screen

| Change | Status | Checked how |
|---|---|---|
| New `app/services/profile-photo.ts`: fetches the signed-in user's own photo or citizenship image from `GET /users/profile/photo/{kind}` with the Bearer token (ApiClient only reads JSON). Web: blob URL. Native: bytes written to a cache file. A 404 means no photo; the picture is released when the screen closes (I-70) | done | mock-tested (11 checks with `fetch`, `expo-file-system` and storage stubbed) and type-checked; not run in a browser or on a device |
| `(online)/profile.tsx`: the avatar circle shows the user's photo (person icon if none or on error); new Documents card shows citizenship front and back with Loading, Not uploaded or Could not be loaded; each picture loads on its own so one failure does not break the screen | done | type-checked only (`tsc --noEmit` exit 0); the screen was not rendered |
| Not in this change: a real run on web and on a device (whether `response.arrayBuffer()` and `File.write` work in the native runtime is unverified); signing the user out on a 401 from a photo request; showing the photo anywhere except the profile screen | open | see I-86 |

`tsc --noEmit` exits 0 (baseline 0). Files that start with `// @ts-nocheck` are not checked by it. No backend code changed. The helper test is a throwaway script (the repo has no TypeScript test folder) and is not committed.

## Live updates on the guardian alerts screen

| Change | Status | Checked how |
|---|---|---|
| New `app/services/guardianSocket.ts`: `connectGuardianAlerts` opens `/ws/guardians`, sends the token as the first message, reconnects every 5 seconds, calls the screen for every server event except `AUTH_OK`, and returns a stop function. Modelled on `organizationAlerts.ts` | done | mock-tested (10 checks with a fake socket and injected timers) and type-checked; never run against a real websocket |
| `(online)/guardian-incidents.tsx`: the 10 second polling became one `refresh` function; the timer and the socket both call it; the Open alerts section shows "Live updates on." or "Live updates off, checking every 10 seconds." | done | type-checked only (`tsc --noEmit` exit 0); the screen was not rendered |
| Cost: any event reloads every connected guardian screen once | accepted | fine at this scale |
| Not in this change: a real connection from Expo, highlighting an escalated incident, a distance filter on `/ws/guardians`, a reporter socket (reporters still poll every 10 seconds) | open | see I-77, I-87 and I-88 |

`tsc --noEmit` exits 0 (baseline 0). Files that start with `// @ts-nocheck` are not checked by it. No backend code changed. The socket test is a throwaway script (the repo has no TypeScript test folder) and is not committed. I-30 is closed (the real guardian flow exists) and I-58 records the real-HTTP check.

## Default emergency kind on the SOS screen

| Change | Status | Checked how |
|---|---|---|
| `(offline)/sos-preview.tsx`: without a chosen kind the sub-type is now empty instead of `accident`, so such a report no longer goes out as `medical.accident` (I-78) | done | helper behaviour function-tested (55 checks, throwaway script, every emergency type); the screen is type-checked only (`tsc --noEmit` exit 0) and was not rendered |
| Quick SOS on Home, the online sub-emergency screen and the offline sub-emergency screen no longer pass `general` (not a known kind; it was already scored by type only) | done | type-checked only; source check that no `subtype: 'general'` is left in the app |
| Not in this change: a run on a device (waits for the Android round) | open | see I-78 |

`tsc --noEmit` exits 0 (baseline 0). Files that start with `// @ts-nocheck` are not checked by it. No backend code changed. The test is a throwaway script (the repo has no TypeScript test folder) and is not committed.

## Live map in the staff incident details

| Change | Status | Checked how |
|---|---|---|
| `GET /api/backend-dashboard/incident/{id}` now returns the assigned guardian's `latitude`, `longitude` and `position_updated_at` (null when none was shared). The route is staff-only through the router dependency | done | function-tested (10 checks, route called directly on a throwaway database copy) |
| `incoming_reports.html`: the details window shows a 240 px Leaflet map with a red incident pin and a green guardian pin; the guardian pin moves on every `GUARDIAN_LOCATION` event for that incident and the view refits when it leaves the screen; the map is removed when the window closes; the Google Maps button stays | done | map code mock-tested (20 checks, the functions cut from the page, fake Leaflet) and the template parsed by Jinja; real Leaflet and tiles never loaded |
| Not in this change: a map in the app, a pin for an unassigned incident's guardian, marking an old position on the map, a tile provider for deployment | open | see I-79, I-89 and I-90 |

No app code changed, so `tsc` was not re-run. The test scripts are throwaway and not committed.

## Incident map on the guardian and organization alerts screens

| Change | Status | Checked how |
|---|---|---|
| `app/services/mapHtml.ts`: a pure module (`MapPin`, `cleanPins`, `incidentPins`, `pinsUpdateScript`, `buildMapHtml`) that builds the map page; marker titles never go into code; `window.__setPins` adds, moves and removes markers in place; Leaflet 1.9.4 is pinned with integrity checksums; OpenStreetMap tiles; a message shows if Leaflet does not load | done | mock-tested (22 checks, fake Leaflet, a hostile title); real Leaflet and tiles never loaded |
| `components/IncidentMap.tsx`: shows that page in an iframe (`srcDoc`) on the web and in `react-native-webview` on phones; pins are pushed in place without reloading the page | done | type-checked only |
| `guardianIncidents.ts`: `MyAlert` now carries the incident `latitude` and `longitude` | done | function-tested (`toMyAlert`) |
| `(online)/guardian-incidents.tsx` and `(online)/organization-alerts.tsx`: a "Show on map" toggle (one map open at a time); the guardian screen shows the incident pin and the guardian's own pin | done | type-checked only |
| Removed the unused `components/StaticMap.tsx` and `components/MapControls.tsx` | done | type-checked (`tsc` exit 0) |
| Not in this change: a map on the reporter's sent screen, a tile provider for deployment, an offline basemap, the problems of the older `components/OpenStreetMap.tsx` | open | see I-79 and I-91 |

`tsc` exit 0 on this branch when these docs were written. No backend file changed. The real map, the web iframe and the phone WebView have never run; they wait for the single Android round. The test scripts are throwaway and not committed.

## Live screen for the reporter after an online SOS

| Change | Status | Checked how |
|---|---|---|
| `services/guardian_tracking.py`: new `reporter_position` returns the accepted guardian's latitude and longitude (5 places) and a straight-line `minutes_away` (assumed 10 m/s, rounded up, at least 1) only at stage ACCEPTED while the position is fresh (IN_PROGRESS, not ARRIVED, under 5 minutes old); otherwise three nulls. The module docstring rule "the reporter never gets coordinates" was rewritten | done | function-tested (throwaway script on a database copy; 30 backend checks together with the route test, 0 failed) |
| `api/sos.py`: `GET /sos/{external_id}/status` now also returns the alert's `latitude` and `longitude` (creator only, null for staff), the location confidence fields, `severity_level`, and the guardian's position and `minutes_away` only when the caller created the incident; staff and admin get no coordinates or minutes from this route | done | function-tested (route function called directly as the creator, as an admin and as a stranger (404), and after ARRIVED) |
| Privacy rule CHANGED: before, the reporter got only a rounded distance and the age of the position; now the incident's own reporter also gets the accepted guardian's current position and a minutes-away estimate, under the same limits and gone at ARRIVED. No guardian phone is sent and no position history is kept | done | function-tested (same script) |
| `app/services/api/types.ts`, `app/services/reporterLive.ts` (step, step label, minutes text, pins, confidence line, severity line) and `app/services/navigationLink.ts` (Google Maps directions link or null) | done | function-tested (49 helper checks, 0 failed; throwaway script) |
| `(offline)/sos-preview.tsx`: after an online send the screen shows one live view: map (`IncidentMap`, blue "me" pin from the alert position, green guardian pin only while on the way), status title, kind, reference, minutes away, distance, the guardian's own estimate, location confidence and search radius, severity, a Call button that dials the emergency number of that kind (not the guardian) and Continue. The old sent banner and its dead checks were removed (they broke `tsc` with TS2367 once the early return narrowed the type); the failed banner stays | done | browser-checked (operator-confirmed: he ran the reporter flow on the web and reported that it worked; no per-step detail was kept); never run on a phone |
| `(online)/guardian-incidents.tsx`: a Navigate button on the current alert opens the Google Maps directions link | done | type-checked only |
| Map checks on the web, operator-confirmed: the guardian alerts screen map loaded OpenStreetMap tiles, the red incident pin, the zoom buttons and the Leaflet attribution, with no red console lines; Accept, Arrived and Completed worked (backend log: `POST /guardians/respond/1` three times and `POST /guardians/location`, all 200); the organization alerts screen map works (red pin, no red console lines; no screenshot seen). The viewer's own pin is BLUE (`me`); green is only for kind `guardian` (staff page and the reporter screen). An earlier claim of a green own pin was wrong | done | browser-checked (operator-confirmed); the real phone WebView, the blue pin moving and tiles on a phone are not verified |
| Not in this change: a routing engine or turn-by-turn, a socket for the reporter (it polls every 10 seconds), the finished look (waits for the UI pass), live screen for SMS or offline sends | open | see I-92 and I-91 |

`tsc` exit 0 on this branch when these docs were written. The reporter live screen was run on the web by the operator (reported as working); it has never run on a phone, and the Navigate button was not reported on. The test scripts are throwaway and not committed.

## Home map and place name

| Change | Status | Checked how |
|---|---|---|
| `app/services/placeName.ts`: on the web asks the public Nominatim server for a short place name (road and area, else city or region); 5 second timeout; successes cached (4 decimals, 50 entries); any failure returns nothing and never throws | done | mock-tested (fake fetch: parsing, cache, failures, timeout, bad positions) |
| `app/services/locationService.ts`: the place name is looked up apart from the position, so a failed lookup no longer throws the position away (before, both shared one `try` and Home fell back to the cache or the default); web uses Nominatim, phones use the Expo geocoder; with no name the address is the coordinates, not "Location Unknown"; `city` is now empty instead of "Kathmandu" when unknown | done | type-checked only (the service itself was not run; the web lookup helper is mock-tested) |
| `app/services/mapHtml.ts` and `components/IncidentMap.tsx`: optional centre and zoom (`cleanView`, `viewUpdateScript`, `window.__setView`), a `fill` option, Leaflet's own zoom buttons hidden when a view is given, and the newest pins and view are re-applied when the page finishes loading (a position that arrived during loading is no longer lost) | done | mock-tested (page script run against a fake Leaflet, 43 checks together with the place name checks, 0 failed); real Leaflet not run for this change |
| `(online)/home.tsx`: the map is now `IncidentMap` (it works on the web; the old `OpenStreetMap.tsx` could not), the blue dot shows only a real position and never the Kathmandu default, the locate button recentres at zoom 16, the zoom buttons stay, the layer button and the empty map click handlers were removed | done | type-checked only (`tsc` exit 0); not browser-checked |
| Not in this change: road routes (the map draws no path and minutes away is still straight-line), the map on `(online)/sub-emergency.tsx` (still the old `OpenStreetMap.tsx`), a keyed place-name provider, the finished look | open | see I-95, I-91 and I-92 |

`tsc` exit 0 on this branch when these docs were written. Home has never run with this code in a browser or on a phone. The operator observed that the position on his desktop is inexact and that Google Maps was inexact there too (probably a Wi-Fi or IP based desktop position, not checked). The test scripts are throwaway and not committed.

## Road route on the reporter live screen

| Change | Status | Checked how |
|---|---|---|
| `backend/services/routing.py` (new): asks the public OSRM demo server (`router.project-osrm.org`) for the driving route with `urllib` only (the backend has no HTTP client library), 4 second timeout; the result is cached (guardian position rounded to 3 decimals, alert to 4; 30 seconds for a success, 10 seconds for a failure); the path is thinned to 150 points; `road_route()` never raises and returns the path, distance in metres and minutes, or nothing | done | function-tested on a throwaway database copy with a fake fetch (parsing, bad answers, cache and expiry, failures, bad positions, thinning); one live call to the demo server earlier returned code Ok, 4781.7 m, 403.4 s for 27.67,85.36 to 27.689,85.389 |
| `backend/api/sos.py`: the status route adds `route` to the guardian block, only for the incident's own reporter while the guardian is on the way; staff get none and cause no lookup; a failed lookup gives `route` null and keeps the position and the straight-line minutes | done | function-tested on a throwaway database copy (creator, staff, stranger, failed lookup, after ARRIVED) |
| `types.ts`, `mapHtml.ts`, `components/IncidentMap.tsx`: optional `route` on the guardian status type; `cleanRoute` drops bad points and thins to 300; `window.__setRoute` draws a blue Leaflet line and an empty path removes it; `IncidentMap` has an optional `route` prop with its own effect and re-applies it when the page loads | done | mock-tested (page script run against a fake Leaflet); real Leaflet not run for this change |
| `reporterLive.ts` and `(offline)/sos-preview.tsx`: `reporterRoute`, `routeSummary` ("About 7 min by road, 4.8 km") and `reporterNote`; the live screen passes the route to the map and shows the road summary instead of the straight-line minutes when there is one | done | helpers mock-tested; the screen itself type-checked only |
| Not in this change: a route on the guardian alerts screen (Navigate is still a Google Maps link) or the staff map, turn-by-turn, traffic, a keyed provider, snapping the user's own position to a road | open | see I-92 and I-96 |

`tsc` exit 0 on this branch when these docs were written. The road line has not been seen in a browser or on a phone ("not browser-checked, operator skipped"): on his desktop the guardian and the alert sit on the same map tile, so no line would show. The operator will check it on a friend's phone after the UI pass. The test scripts are throwaway and not committed.

## Nearby-only alert events on the guardian socket

| Change | Status | Checked how |
|---|---|---|
| `backend/ws/guardians.py`: the manager now remembers each connection's user id and whether it is staff; `GUARDIANS_PINGED` and `INCIDENT_ESCALATED` (they carry the incident position) go only to staff and to the users in the event's own `guardians` list (the guardians the radius search found); every other event still goes to every connection; a connection with no identity, a missing list or a list of the wrong type gets none of the two events (fails closed); the identity is dropped on disconnect and when a dead socket is pruned | done | function-tested with fake sockets (24 checks together with the staff check, 0 failed); the app imports; no real socket was connected |
| `backend/core/ws_auth.py`: new `is_staff_user(user_id)` (active admin or dispatcher; any doubt gives False) | done | function-tested on a throwaway copy of the real database (admin, guardian, plain user, unknown id, no id, a bool) |
| Not in this change: a distance check in the socket itself (the search list is the filter, so no new distance maths), the app (it still reloads on any event it receives), the escalation to staff-only views | open | see I-87 |

Only backend files changed, so `tsc` was not run. No guardian socket has been watched receiving or missing an event in a browser or on a phone. The test script is throwaway and not committed.

## Road route on the guardian alerts screen

| Change | Status | Checked how |
|---|---|---|
| `backend/api/guardians.py`: `GET /guardians/my-alert` adds `route` to the alert (path, distance in metres, minutes from the same `road_route` as the reporter screen), from the guardian's stored position to the alert, only while the stage is ACCEPTED; no stored position, a failed lookup, or ARRIVED gives `route` null (and no lookup for the last two cases that need none); the old keys are unchanged | done | function-tested on a throwaway database copy with a fake route (14 checks, 0 failed): route returned, lookup arguments, failed lookup, no stored position, ARRIVED, COMPLETED |
| `types.ts`, `guardianIncidents.ts`: optional `route` on the alert type, kept by `toMyAlert`; new `myAlertRoute` (path to draw, only while on the way) and `myAlertRouteText` ("About 7 min by road, 4.8 km. The time is a driving estimate without traffic.") | done | mock-tested (21 checks, 0 failed) |
| `(online)/guardian-incidents.tsx`: the "Your alert" card passes the route to `IncidentMap` and shows the road text under the map; Navigate is unchanged and still opens the Google Maps link | done | type-checked only (`tsc` exit 0); not browser-checked |
| Not in this change: a route on the open-alerts list (those maps still show pins only), the staff map (a separate server-rendered page, `incoming_reports.html`), turn-by-turn, traffic, a keyed provider | open | see I-96 |

`tsc` exit 0 on this branch when these docs were written. The first backend test run failed 6 checks because the copy of the real database also holds incident 4 (IN_PROGRESS, assigned to guardian 1), and `get_current_alert` returns the newest such incident; the test was fixed to clear it on the throwaway copy only, the route code was not the cause. The real database may still hold that state, so inspect it before any browser retest. The line has not been seen in a browser or on a phone. The test scripts are throwaway and not committed.

## Road route on the staff incident map

| Change | Status | Checked how |
|---|---|---|
| `backend/api/dashboard.py`: `GET /api/backend-dashboard/incident/{id}` adds `route` (path, distance in metres, minutes, from the same `road_route` as the other screens) inside `assigned_guardian`, only while the incident is IN_PROGRESS, the guardian has a stored position, and the guardian's latest response for the incident is none (assigned by staff) or ACCEPTED; any other case, or a failed lookup, gives `route` null and the old keys are unchanged; the lookup runs through `run_in_threadpool` because the handler is async and a lookup can wait up to 4 seconds | done | function-tested on a throwaway database copy (19 checks, 0 failed, as printed by the build block) |
| `backend/template/incoming_reports.html` (inside the map block): new `drawRoute` draws a blue Leaflet line (`#2563eb`, weight 5) and fits the map to it; the line is fixed when the details window is opened (the socket moves only the green pin, the line does not follow it); the legend under the map mentions the blue line | done | page script mock-tested against a fake Leaflet (10 checks, 0 failed, as printed by the build block); real Leaflet and tiles not run for this change |
| Not in this change: a line that follows the live pin, a route on the open-alerts list maps, turn-by-turn, traffic, a keyed provider | open | see I-96 |

Only backend and page files changed, so `tsc` was not run; the app imported. The route is fetched again only when the details window is opened again. The line has not been seen in a browser ("not browser-checked"): the operator skipped it because his desktop position sits on the same map tile as the alert; it will be part of the single test round. The test scripts are throwaway and not committed.

## Shared incident map on the emergency type screen

| Change | Status | Checked how |
|---|---|---|
| `(online)/sub-emergency.tsx`: the map is now `IncidentMap` (centre and zoom through the `view` prop), as on Home; the blue You pin shows only a real position and never the Kathmandu default; the locate button recentres at zoom 16; the zoom buttons stay; the layer button, its unused tile layer state and the two empty map handlers were removed | done | type-checked only (`tsc` exit 0); not browser-checked |
| `components/OpenStreetMap.tsx` deleted: a search of the app code found no other user | done | type-checked only (`tsc` exit 0 after the delete) |
| Not in this change: the finished look of the screen, a keyed tile provider, a road route on this screen (it has none) | open | see I-91 and I-95 |

The older STATUS lines above that mention the old component are history and were left as written. The screen has never run with this code in a browser or on a phone. The test scripts are throwaway and not committed.

## Volunteer and organization reject and reschedule tests

| Change | Status | Checked how |
|---|---|---|
| Volunteer reject (`VolunteerService.reject`): the stage becomes rejected, the reason is stored, one event is logged (from stage, to stage, actor, note); an empty or 501-character reason and an unknown id are refused and change nothing; rejecting twice, or after approval, gives 409; works from submitted and from verified; the stored photo files are deleted from the given folder while the document rows and events stay; a stored name like `../outside.txt` cannot delete a file outside the folder | done | function-tested on a throwaway database copy with a temporary photo folder (40 checks together with the ones below, 0 failed) |
| Dashboard route `change_volunteer_stage` called directly: unknown action 400, reject gives a 303 redirect, the reason is stored, the photos are deleted from the configured folder, rejecting again gives 409, an approved application is refused | done | function-tested (route function called directly, not over HTTP) |
| Re-apply: after a rejection the user can submit a new application (a new row; `get_for_user` returns the newest); a second application while one is open gives 409; the same for organizations | done | function-tested |
| Organization reschedule (`schedule_meeting` again while the stage is meeting_scheduled): the stage stays, the new time and details replace the old ones, a second event is logged; a non-date or empty details is refused and leaves the meeting unchanged; refused with 409 on submitted, after terms are agreed and after rejection | done | function-tested |
| Organization reject: works from the meeting_scheduled and terms_agreed stages (the only two stages tested), reason and event stored, again gives 409, empty reason 400, unknown id 404 | done | function-tested |
| Not in this change: a volunteer reschedule (it does not exist: volunteers have only submitted, verified, approved and rejected), HTTP-level calls of the routes, any code change (no bug was found) | open | see I-97 |

No code changed, so `tsc` was not run. The real `uploads/volunteer_documents` folder and the real database were not touched (the file count stayed equal). The test script is throwaway and not committed.
