"""Send a new incident to the organizations whose abilities allow it."""
import logging
from services import ability_service
from ws.organizations import manager as organization_ws
from ws.publish import publish

logger = logging.getLogger("bachao.abilities")


def notify_organizations(incident, db) -> int:
    """Alert eligible members over /ws/organizations. Returns how many members were addressed.
    A failure here must never turn a saved incident into an error response."""
    try:
        total = 0
        for org, user_ids in ability_service.alert_targets(incident.type.value, db):
            publish(organization_ws, {
                "event": "ORGANIZATION_ALERT",
                "user_ids": user_ids,
                "organization": {"id": org.id, "name": org.name},
                "incident": {
                    "id": incident.id,
                    "external_id": incident.external_id,
                    "type": incident.type.value,
                    "latitude": incident.latitude,
                    "longitude": incident.longitude,
                    "location_confidence": incident.location_confidence,
                    "search_radius_m": incident.search_radius_m,
                    "created_at": incident.created_at.isoformat() if incident.created_at else None,
                },
            })
            total += len(user_ids)
        return total
    except Exception:
        logger.exception("Organization alert failed")
        return 0
