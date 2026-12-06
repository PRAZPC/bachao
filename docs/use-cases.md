# Use cases

Who uses Bachao, what they do with it and how a report moves through the system. Written from the README, `architecture.md` and `api.md`; the diagrams were **not rendered on GitHub** while writing, and nothing was run.

## Actors

| Actor | Who they are |
|---|---|
| Reporter | Anyone who sends an emergency report, online from the app or offline by SMS. |
| Guardian | An approved community responder (certificate and staff approval) who receives alerts and goes to the scene. |
| Staff | Admins and dispatchers who use the server-rendered dashboard. |
| Organization member | A member of an approved organization (for example a medical centre) who gets alerts for the organization. |
| Volunteer applicant | A person who applies as a volunteer. |
| SMS gateway phone | A phone that forwards the offline text to the backend. Its code is not in this repository (I-06). |

## Overview

```mermaid
flowchart LR
    Reporter(["Reporter"])
    Guardian(["Guardian"])
    Staff(["Staff"])
    Member(["Organization member"])
    Applicant(["Volunteer applicant"])
    Gateway(["SMS gateway phone"])

    subgraph Bachao
        UC1("Send an online SOS")
        UC2("Send an offline SMS SOS")
        UC3("Follow the help on the way")
        UC4("Receive and answer an alert")
        UC5("Share position, arrive, complete")
        UC6("Watch incoming reports")
        UC7("Assign or unassign a guardian")
        UC8("Review guardian, volunteer and organization applications")
        UC9("Receive organization alerts")
        UC10("Update an incident status")
        UC11("Apply as a volunteer")
    end

    Reporter --- UC1
    Reporter --- UC2
    Reporter --- UC3
    Gateway --- UC2
    Guardian --- UC4
    Guardian --- UC5
    Staff --- UC6
    Staff --- UC7
    Staff --- UC8
    Member --- UC9
    Member --- UC10
    Applicant --- UC11
```

## The use cases

| Use case | Actor | What happens | Result |
|---|---|---|---|
| Send an online SOS | Reporter | Chooses the emergency type, the app sends the position with the SOS. | An incident is saved as `ACTIVE` with source `APP`. |
| Send an offline SMS SOS | Reporter, gateway phone | With no data, the app builds a short text and opens the phone's SMS app. The gateway phone forwards it to the backend. | An incident with source `SMS`, position taken from the geohash. See `sms-protocol.md`. |
| Follow the help on the way | Reporter | The live screen polls the status every 10 seconds. | Shows the accepted guardian's position and a road route while on the way. SMS reporters never see this screen. |
| Receive and answer an alert | Guardian | Up to 5 available, approved guardians with a stored position within 50 km are pinged. One accepts, or declines. | The first accept moves the incident to `IN_PROGRESS`. A guardian cannot accept an alert from their own user. |
| Share position, arrive, complete | Guardian | While on the way the guardian sends their position (every 5 to 60 seconds), then marks arrived and completed. | Completed sets `RESOLVED` and frees the guardian. |
| Watch incoming reports | Staff | The dashboard shows reports live with a map. | Staff see new reports, severity and guardian positions. |
| Assign or unassign a guardian | Staff | Staff pick a guardian from the dashboard. | Assign sets `IN_PROGRESS`, unassign sets `ACTIVE` (no status checks, I-100). |
| Review applications | Staff | Staff verify, approve or reject guardian, volunteer and organization applications. | An approved guardian gets the `GUARDIAN` role. |
| Receive organization alerts | Organization member | The organization alerts screen receives matching incidents live. | Members see reports their organization's abilities cover. |
| Update an incident status | Organization member | A member with the right ability sets in progress, resolved or cancelled. | The only place `CANCELLED` is set. |
| Apply as a volunteer | Volunteer applicant | Sends a form with details and up to six photos. | Staged approval: submitted, verified, approved or rejected. |

## Online SOS, from report to resolved

```mermaid
sequenceDiagram
    actor R as Reporter
    participant App
    participant API as Backend
    participant DB as Database
    actor G as Guardian
    actor S as Staff

    R->>App: Choose type and send SOS
    App->>API: POST /api/sos with position
    API->>DB: Save incident as ACTIVE
    API->>API: Score severity, find nearest guardians
    API-->>S: Incident event on the staff channel
    API-->>G: GUARDIANS_PINGED to the nearby guardians
    G->>API: Accept
    API->>DB: Incident IN_PROGRESS, guardian busy
    loop Every 5 to 60 seconds
        G->>API: Send position
    end
    loop Every 10 seconds
        App->>API: Poll status
        API-->>App: Guardian position and road route
    end
    G->>API: Arrived
    G->>API: Completed
    API->>DB: Incident RESOLVED, guardian free
```

If no guardian accepts, staff can assign one from the dashboard (the incident is `IN_PROGRESS`, with no guardian response row and no WebSocket event).

## Offline SMS SOS

```mermaid
sequenceDiagram
    actor R as Reporter
    participant App
    participant SMS as Phone SMS app
    participant GW as Gateway phone
    participant API as Backend

    R->>App: Choose type with no data connection
    App->>SMS: sms link with the coded text
    R->>SMS: Press send
    SMS->>GW: Text with type, geohash, ID and kind
    GW->>API: POST /api/sms/ingress with X-SMS-Secret
    API->>API: Decode, check for a repeat in the last hour
    API->>API: Save incident with source SMS, notify guardians and staff
    API-->>GW: received, or duplicate
```

From the save onward an SMS incident follows the same path as an online one.

## Incident states

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: report saved
    ACTIVE --> IN_PROGRESS: guardian accepts or staff assign
    IN_PROGRESS --> RESOLVED: guardian completes or organization status
    IN_PROGRESS --> CANCELLED: organization status
    ACTIVE --> CANCELLED: organization status
    IN_PROGRESS --> ACTIVE: staff unassign
```

The rules and the exceptions are in `architecture.md`. The organization status route has no transition rules that were read to forbid the extra arrows; they are drawn because the route accepts those targets.

## Not read

The app screens for each step (flows are taken from the README and the API reference), the middleware, and how severity changes who is pinged.
