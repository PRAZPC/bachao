from typing import List
from backend.model.incident import Incident
from backend.services.guardians import find_nearest_guardians
from backend.ws.incidents import manager as incident_ws
from backend.ws.guardians import manager as guardian_ws

INCIDENTS: List[Incident] = []

def handle_incident(incident: Incident):
    INCIDENTS.append(incident)

    guardians = find_nearest_guardians(incident.lat, incident.lng)

    incident_ws.broadcast({
        "event": "INCIDENT_CREATED",
        "incident": incident.dict(),
        "guardians_notified": len(guardians)
    })


    guardian_ws.broadcast({
        "event": "GUARDIANS_PINGED",
        "incident_id": incident.id,
        "guardians": [g.dict() for g in guardians]
    })
