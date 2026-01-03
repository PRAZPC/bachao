"""
Local SMS decoder for backend - copied from sms_core to avoid import issues
This is a temporary solution until proper package management is set up
"""

from model.incident import Incident

TYPE_MAP = {
    "M": "Medical",
    "P": "Police", 
    "F": "Fire",
    "G": "General",
    "N": "Natural Disaster",
    "A": "Accident"
}

class SMSDecodeError(Exception):
    """Custom exception for SMS decoding errors"""
    pass

def decode_geohash(geohash: str) -> tuple[float, float]:
    """
    Decode geohash to latitude and longitude coordinates
    For now, using fallback coordinates (Kathmandu) - should be replaced with proper geohash decoding
    """
    # TODO: Implement proper geohash decoding library
    # This is a placeholder that returns Kathmandu coordinates
    return 27.6710, 85.3240

def decode_sms(body: str, source: str = "SMS") -> Incident:
    """
    Decode emergency SMS message in format: SOS-{TYPE}-{GEOHASH}-{ID}
    
    Args:
        body: SMS message body
        source: Source of the message (default: "SMS")
        
    Returns:
        Incident: Backend incident model
        
    Raises:
        ValueError: If SMS format is invalid or parsing fails
    """
    try:
        # Remove any whitespace and convert to uppercase
        body = body.strip().upper()
        
        # Split the message by dashes
        parts = body.split("-")
        
        # Validate basic format: should have at least 3 parts starting with SOS
        if len(parts) < 3 or parts[0] != "SOS":
            raise SMSDecodeError(f"Invalid SOS format. Expected: SOS-TYPE-GEOHASH-ID, got: {body}")
        
        # Extract components
        emergency_code = parts[1]
        geohash = parts[2]
        incident_id = parts[3] if len(parts) > 3 else None
        
        # Validate emergency type
        if emergency_code not in TYPE_MAP:
            raise SMSDecodeError(f"Unknown emergency type: {emergency_code}. Valid types: {list(TYPE_MAP.keys())}")
        
        # Validate geohash (basic check)
        if not geohash or len(geohash) < 3:
            raise SMSDecodeError(f"Invalid geohash: {geohash}")
        
        # Decode coordinates from geohash
        lat, lng = decode_geohash(geohash)
        
        # Return backend Incident model
        return Incident(
            type=TYPE_MAP[emergency_code],
            lat=lat,
            lng=lng,
            source=source
        )
        
    except SMSDecodeError as e:
        raise ValueError(f"SMS decode failed: {e}")
    except Exception as e:
        raise ValueError(f"Unexpected error during SMS decode: {e}")