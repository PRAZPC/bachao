from backend.model.incident import Incident


TYPE_MAP = {
    "M": "Medical",
    "P": "Police",
    "F": "Fire"
}

def decode_sms(body: str, source: str = "SMS") -> Incident:

  ##  format: SOS-M-v7mz3-X9

    try:
        parts = body.split("-")
        if len(parts) < 3 or parts[0] != "SOS":
            raise ValueError("Invalid SOS format")

        emergency_code = parts[1]
        geohash = parts[2]


        lat, lng = 27.6710, 85.3240
#paxi google use
        return Incident(
            type=TYPE_MAP.get(emergency_code, "Unknown"),
            lat=lat,
            lng=lng,
            source=source
        )

    except Exception as e:
        raise ValueError(f"SMS decode failed: {e}")
