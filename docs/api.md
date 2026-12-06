# API reference

Every REST route of the backend, written from the route code in `backend/api/` on 2026-12-06. Nothing was run for this document. Routes whose answer shape was not read are marked "shape not read". Interactive documentation is served at `/docs`; `backend/api/api.json` is an old snapshot that goes stale (I-83), so prefer this file or `/docs`. How the pieces fit together is in [architecture.md](architecture.md); known problems are in [ISSUES.md](ISSUES.md).

## Conventions

- All routes are under `/api` (setting `API_PREFIX`), except the root route `GET /` and the WebSockets under `/ws`.
- Errors are JSON `{"detail": ...}`. A body that fails validation answers 422. The error handler middleware answers 500; its body was not read.
- Enum values in answers are lowercase for statuses and roles (`active`, `in_progress`, `resolved`, `cancelled`; `user`, `guardian`, `dispatcher`, `admin`) and capitalised for incident types (`Medical`, `Police`, `Fire`, `General`, `Natural Disaster`, `Accident`). Time stamps are ISO 8601 strings.
- A phone number is accepted as 10 digits; the +977 or 00977 prefix, spaces and symbols are optional. Anything else is refused (422 on JSON bodies, 400 on form bodies).
- Rate limits: 60 per minute and 1000 per hour per client; the SMS ingress route has its own 600 per minute and 10000 per hour (see architecture.md).

### Access levels used below

| Level | Meaning |
|---|---|
| None | No sign-in. |
| Bearer | `Authorization: Bearer <token>` from a sign-in or registration; 401 if invalid, or if the account is deleted or inactive. |
| Staff | An active admin or dispatcher, by the `bachao_staff_session` cookie or a Bearer token. Not signed in: 303 to the sign-in form for a browser page request, otherwise 401; signed in but not staff: 403. |
| Admin | Staff, and then `require_admin` in `api/dashboard.py` (its body was not read; by its name it allows admins only). |
| Gateway | Header `X-SMS-Secret`: missing 401, wrong 403, not configured 503 (open while `debug` is on). |

## Health and root

| Route | Access | Answer |
|---|---|---|
| `GET /api/health` | None | `{"status": "ok"}` |
| `GET /` | None | A status object with version, a feature list, the text "SQLite with SQLAlchemy" (always, see I-50) and `docs: /docs`. |

## Users (`/api/users`)

The one-time codes are fixed development values (`core/dev_otp.py`, I-27); a wrong code answers 400 `Invalid OTP`.

| Route | Access | Input | Answer |
|---|---|---|---|
| `POST /verify-phone` | None | JSON `phone_number`, `otp` (integer) | Existing user: `message`, `is_new_user: false`, `user_exists: true`, `user_id`, `access_token`. New number: `message`, `is_new_user: true`, `user_exists: false`, `session_id`, `next_step: 2`. |
| `POST /register/step1` | None | JSON `phone_number`, `otp` | `message`, `session_id`, `next_step: 2`, `is_new_user: true`. 409 if the user exists. |
| `POST /register/step2` | None | Form `session_id`, `name`, `age` (0 to 120), `email`, optional `nid` | `message`, `session_id`, `next_step: 3`. Any failure answers 400. |
| `POST /register/step3` | None | Multipart `session_id`, files `user_photo`, `citizenship_photo_front`, `citizenship_photo_back`, optional form `emergency_contact_name` (up to 100 characters), `emergency_contact_phone` (7 to 20 characters), `blood_group` (up to 20 characters) | `message`, `access_token`, `token_type: "bearer"`, `user` (`id`, `name`, `email`, `phone_number`, `role`). The optional values are checked before any file is saved; a photo whose declared type is not JPEG or PNG gives 400. |
| `POST /login` | None | Form `phone_number`, `otp` (integer) | `access_token`, `token_type`, `user` (same fields). 401 `User not found`. |
| `GET /profile` | Bearer | | `id`, `name`, `email`, `phone_number`, `age`, `emergency_contact_name`, `emergency_contact_phone`, `blood_group`, `role`, `is_verified`, `created_at`. |
| `GET /profile/photo/{kind}` | Bearer | `kind` is `photo`, `citizenship_front` or `citizenship_back` | The signed-in user's own image file (private, no-store, nosniff; anything that is not a jpg or png is sent as a download). 404 if absent. |

Registration is three calls tied together by the `session_id`; the session expires (service not read in full).

## Guardians (`/api/guardians`)

| Route | Access | Input | Answer |
|---|---|---|---|
| `POST /register` | Bearer | Multipart `certificate_type` (1 to 50 characters), file `certificate_photo` (JPEG or PNG, up to 5 MB, content type and file signature checked), optional `organization_name` (200), `zone` (200), `shift_preference` (100), `specialization` (300) | `message`, `guardian_id`, `status: "pending_approval"`, `certificate_type`. 400 if the user is already a guardian or a field is bad. |
| `GET /profile` | Bearer | | `id`, `certificate_type`, `is_available`, `is_approved`, `total_responses`, `successful_responses`, `created_at`. 404 if no guardian record. |
| `GET /my-alert` | Bearer, approved guardian | | `{"alert": null}`, or `alert` with `id`, `external_id`, `type`, `latitude`, `longitude`, `creator` (name), `created_at`, `stage` (`ACCEPTED` or `ARRIVED`), `estimated_arrival_min`, `route` (road route while ACCEPTED and a position is stored). 403 if not a guardian or not approved. |
| `POST /respond/{incident_id}` | Bearer, approved guardian | Form `response_type` (`ACCEPTED`, `DECLINED`, `ARRIVED` or `COMPLETED`), optional `estimated_arrival` (0 to 1440 minutes), `notes` (up to 1000 characters) | `message`, `response_id`, `incident_id`, `estimated_arrival`. 404 unknown incident; 403 own alert on accept, or not assigned to you on arrived and completed; 409 already taken or closed, or no longer in progress; 400 bad value. Publishes `GUARDIAN_RESPONDED`. |
| `POST /location` | Bearer, guardian record (approval is not checked) | Form `latitude`, `longitude` | `message`, `latitude`, `longitude`, `last_update`, `next_update_in_s`, `tracking`. 400 out of range. |
| `POST /availability` | Bearer, guardian record (approval is not checked) | Form `is_available` (boolean) | `message`, `is_available`. |
| `GET /pending` | Bearer, role ADMIN | | List of `id`, `user_name`, `user_email`, `certificate_type`, `created_at` of unapproved guardians. 403 otherwise (dispatchers are refused here). |
| `POST /approve/{guardian_id}` | Bearer, role ADMIN | | `message`, `guardian_id`, `user_name`; sets the user's role to GUARDIAN when it was USER. 400 if not found. |

## SOS (`/api/sos`)

| Route | Access | Input | Answer |
|---|---|---|---|
| `POST /api/sos` (also with a trailing slash) | Bearer | JSON `type`, `lat` (-90 to 90), `lng` (-180 to 180), `device_id`; optional `accuracy_m` (0 to 100000), `age_s` (0 to 2592000), `request_id` (8 to 50 characters of letters, digits and hyphens), `sub_type` (up to 40 characters, a type id and optionally a dot and a kind id, such as `medical.cardiac_arrest`) | `status: "created"`, `incident_id` (the external id, a UUID unless `request_id` was sent), `database_id`, `guardians_notified`, `location` (`confidence`, `accuracy_m`, `age_s`, `search_radius_m`). A repeated `request_id` from the same user returns the stored incident with `duplicate: true` and `guardians_notified: 0`; another user's id gives 409; an unknown type gives 422. |
| `GET /api/sos/{external_id}/status` | Bearer: the incident's creator, a dispatcher or an admin; anyone else gets 404 | | `reference`, `type`, `status`, `created_at`, `updated_at`, `latitude` and `longitude` (creator only, otherwise null), the location quality fields, `severity_level`, `guardian` (null, or `name`, `certificate_type`, `stage`, `estimated_arrival_min`, `distance_km`, `position_age_s`, and for the creator only `latitude`, `longitude`, `minutes_away`, `route`). The position fields are filled only while the guardian is on the way and the position is fresh. |

## SMS gateway (`/api/sms`)

| Route | Access | Input | Answer |
|---|---|---|---|
| `POST /ingress` | Gateway | JSON `body` (up to 1000 characters), optional `sender` (up to 32 characters) | `status: "received"`, `source: "sms"`, `incident_id`, `database_id`; for a repeated text `status: "duplicate"` with the first incident. 422 if the text is not a valid emergency SMS. |

## Dispatch (`/api/dispatch`)

| Route | Access | Answer |
|---|---|---|
| `GET /incidents` | Bearer | Admin and dispatcher: the 100 newest incidents. Approved guardian: all active incidents. Anyone else: their own incidents. Each item: `id`, `external_id`, `type`, `latitude`, `longitude`, `source`, `status`, `creator` (name), `sender_phone`, `created_at`, `updated_at`, plus the location quality and severity fields. |
| `GET /incidents/active` | Bearer | Same visibility rules, active incidents only. Each item: `id`, `external_id`, `type`, `latitude`, `longitude`, `source`, `creator`, `created_at`, plus the location quality and severity fields. |

A user with the GUARDIAN role but no approved guardian record gets 403 on both routes.

## Organizations (`/api/organizations`)

Refusals from the organization service carry the status code the service chose (its body was not read in full).

| Route | Access | Input | Answer |
|---|---|---|---|
| `POST /register` | Bearer | Multipart `name`, `organization_type`, file `document` (JPEG or PNG, up to 5 MB), optional `zone`, `is_public`, `staff_count`, `shift_hours`, `specialization`, `emergency_vehicles`, `additional_details`, `contact_phone` | `message`, `organization_id`, `stage`. |
| `GET /mine` | Bearer | | `{"organization": null}` or `organization` with `id`, `name`, `organization_type`, `stage`, `is_owner`, `created_at`. For the owner also `rejection_reason`, `meeting_at`, `meeting_details`, `needs`, `agreed_terms` when they exist. Once approved: `members` (`user_id`, `name`, `phone_number`, `role` of active members; shown to the owner and to members), `can_manage_members`, and `assignable_roles` when the caller may manage members. |
| `POST /{organization_id}/members` | Bearer, owner or a member allowed to manage members | Form `phone_number` | `message`, `user_id`. |
| `DELETE /{organization_id}/members/{user_id}` | Same | | `message`. The owner cannot be removed. |
| `POST /{organization_id}/members/{user_id}/role` | Same | Form `role` | `message`, `user_id`, `role`. Never to or from `owner`. |

### Organization incidents (same prefix)

These are the routes for a member whose organization and role hold the matching abilities (see architecture.md).

| Route | Access | Input | Answer |
|---|---|---|---|
| `GET /mine/abilities` | Bearer | | `organization` (`id`, `name`, or null), `can_receive_alerts`, `can_view_details`, `can_update_status`, `allowed_statuses`, `incident_types`. Answers 200 with "no" values for a non-member. |
| `GET /mine/incidents` | Bearer, needs the receive-alerts ability (else 403) | | `organization` and `incidents`: up to 50 of the newest 200 active or in-progress incidents, filtered by the organization's incident types. Each: `id`, `external_id`, `type`, `status`, `latitude`, `longitude`, `location_confidence`, `search_radius_m`, `created_at`, and with the view-details ability `description` and `reported_by`. |
| `POST /incidents/{incident_id}/status` | Bearer, needs the update-status and receive-alerts abilities | Form `status`: `in_progress`, `resolved` or `cancelled` | `incident_id`, `status`. 404 unknown incident; 403 no ability or status not allowed; 400 unknown status. Appends a note to the incident and publishes `INCIDENT_STATUS_CHANGED` to staff. |

## Volunteers (`/api/volunteers`)

| Route | Access | Input | Answer |
|---|---|---|---|
| `POST /register` | Bearer | Multipart `license_number`, `specialization`, optional `years_of_experience`, `organization_name`, `contact_phone`; files `profile_photo` (required), and optional `medical_id`, `police_id`, `certifications`, `additional_cert_1`, `additional_cert_2` (each JPEG or PNG, up to 5 MB; all checked before anything is written) | `message`, `volunteer_id`, `stage`. 400 without a profile photo. |
| `GET /mine` | Bearer | | `{"volunteer": null}` or `volunteer` with `id`, `stage`, `license_number`, `specialization`, `years_of_experience`, `organization_name`, `created_at`, and `rejection_reason` when rejected. |

## Staff sign-in

| Route | Access | Input | Answer |
|---|---|---|---|
| `GET /api/staff/login` | None | | The sign-in HTML form. |
| `POST /api/staff/login` | None | Form `phone_number`, `otp` (integer) | Redirect to `/api/backend-dashboard` and the 8-hour cookie. One answer for every failure: 401 HTML `Sign-in failed.` |
| `POST /api/staff/logout` | None | | Redirect to the sign-in form and the cookie is cleared. A token already issued stays valid until it expires (I-39). |

## Staff dashboard (`/api/backend-dashboard`)

The whole router requires Staff. Routes marked Admin also call `require_admin`.

| Route | Access | Input | Answer |
|---|---|---|---|
| `GET /backend-dashboard` | Staff | | HTML page; shape not read. |
| `GET /backend-dashboard/users` | Staff | | HTML page; shape not read. |
| `GET /backend-dashboard/incoming-reports` | Staff | | HTML page; shape not read. |
| `GET /backend-dashboard/abilities` and `POST /backend-dashboard/abilities` | Staff (admin only according to I-62) | | The abilities page and its form actions; shape not read. |
| `GET /backend-dashboard/stats` | Staff | | `total_users`, `total_reports`, `active_emergencies`, `total_guardians`, `approved_guardians`, `available_guardians`, `pending_guardians`. |
| `GET /backend-dashboard/incidents` | Staff | Query `limit` (default 20) | List of `id`, `external_id`, `type`, `status`, `latitude`, `longitude`, `description`, `created_at`, `source`, `creator_id`, `assigned_guardian_id`. |
| `GET /backend-dashboard/guardians` | Staff | | List of `id`, `user_id`, `is_approved`, `is_available`, `total_responses`, `successful_responses`, `created_at`. |
| `GET /backend-dashboard/ws-token` | Staff | | `token` (valid 5 minutes) and `expires_in: 300`, not cached. Used to open `/ws/incidents`. |
| `GET /backend-dashboard/incident/{incident_id}` | Staff | | A dictionary built as `incident` (ids, type, status, position, source, description, notes, sender phone, response times, time stamps), `creator` (name, email, phone, age, `nid`, role, or null) and `assigned_guardian` (guardian id, position and its time, certificate type, availability, counters, `route`, and the guardian's user, or null). `route` is looked up only while the incident is in progress, the guardian has a stored position and the latest response is ACCEPTED or missing. The `return` statement of this function was not in the lines read. 404 if unknown. |
| `POST /backend-dashboard/assign-guardian` | Staff | Form `incident_id`, `guardian_id` | `message`, `incident_id`, `guardian_id`. 404 unknown incident or guardian; 400 if the guardian is not available or not approved. Sets IN_PROGRESS and marks the guardian busy (see I-100). |
| `POST /backend-dashboard/unassign-guardian` | Staff | Form `incident_id` | `message`, `incident_id`. Sets the incident back to ACTIVE and frees the assigned guardian (see I-100). |
| `GET /backend-dashboard/organization-document/{organization_id}` | Admin | | The uploaded document file; 404 if missing. |
| `POST /backend-dashboard/organization-stage` | Admin | Form `organization_id`, `action` (`verify`, `meeting`, `terms`, `approve` or `reject`), optional `note`, `meeting_at` (ISO date and time, for `meeting`), `meeting_details`, `needs` and `terms` (for `terms`) | Redirect (303) to the users page. 400 for an unknown action or a bad meeting time. |
| `GET /backend-dashboard/volunteer-document/{document_id}` | Admin | | One volunteer photo (no-store, nosniff); 404 if missing or deleted. |
| `POST /backend-dashboard/volunteer-stage` | Admin | Form `volunteer_id`, `action` (`verify`, `approve` or `reject`), optional `note` | Redirect (303) to the users page. A rejection deletes the photo files and keeps the rows. |
| `GET /backend-dashboard/guardian-certificate/{guardian_id}` | Admin | | The certificate file; 404 if missing. |
| `POST /backend-dashboard/approve-guardian` | Admin | Form `guardian_id` | Redirect (303) to the users page; 404 if not found. |
| `GET /backend-dashboard/user-photo/{user_id}/{kind}` | Admin | `kind` as in the user photo route | A citizen's image file; 404 if absent. |

## Metrics

| Route | Access | Answer |
|---|---|---|
| `GET /api/metrics` | None (see I-99) | Overall statistics collected by the metrics middleware. |
| `GET /api/metrics/endpoint/{endpoint}` | None | Statistics for one path. |
| `GET /api/metrics/summary` | None | `total_requests`, `requests_per_minute`, `uptime_seconds`, `status` (`healthy` or `degraded`). |

The counters live in process memory.

## WebSockets

`/ws/incidents`, `/ws/guardians` and `/ws/organizations` are described in [architecture.md](architecture.md): who may connect, how a client authenticates and which events each channel sends.

## What this reference does not cover

- The HTML pages and the abilities form (shapes not read), the end of the incident details route, and the bodies of the organization, volunteer, user and ability services (the status codes of their refusals).
- The middleware answers (429 for rate limiting, the request size limit, the versioning headers).
- The field names of the location quality and severity fields in the dispatch and status answers (they come from helper functions that were not read here).
