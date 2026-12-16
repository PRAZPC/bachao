"""Pure projections onto existing Bachao requests for contract checks."""

from hashlib import sha256

from ..contracts.common import ContractError, Document
from ..contracts.events import validate_event

GUARDIAN_RESPONSES = {
    "guardian_accepted": "ACCEPTED",
    "guardian_declined": "DECLINED",
    "guardian_arrived": "ARRIVED",
    "incident_resolved": "COMPLETED",
}


def sos_payload(event: Document) -> Document:
    """Construct the body for SOSRequest. A future replay owns authentication."""
    event = validate_event(event)
    if event["type"] != "report_created":
        raise ContractError(
            "Only a report_created event can be projected to SOSRequest"
        )
    report = event["payload"]
    identity = f"{event['run_id']}:{event['incident_id']}".encode()
    return {
        "type": report["category"],
        "lat": report["location"]["latitude"],
        "lng": report["location"]["longitude"],
        "device_id": f"simulation-{report['reporter_id']}",
        "request_id": "sim-" + sha256(identity).hexdigest()[:40],
        "sub_type": report.get("subtype"),
        "description": report.get("description"),
        "accuracy_m": report.get("location_accuracy_m"),
        "age_s": report.get("location_age_s"),
    }
