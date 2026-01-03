

TYPE_MAP = {
    "M": "Medical",
    "P": "Police", 
    "F": "Fire",
    "G": "General",
    "N": "Natural Disaster",
    "A": "Accident"
}

class SMSDecodeError(Exception):
    ## error ko lagi
    pass

class DecodedIncident:
    """Data class for decoded incident information"""
    def __init__(self, type: str, lat: float, lng: float, source: str = "SMS", geohash: str = None, incident_id: str = None):
        self.type = type
        self.lat = lat
        self.lng = lng
        self.source = source
        self.geohash = geohash
        self.incident_id = incident_id

def decode_geohash(geohash: str) -> tuple[float, float]:

    # baki garna : Implement proper geohash decoding library

    return 27.6710, 85.3240

def decode_sms(body: str, source: str = "SMS") -> DecodedIncident:
    """
    Decode emergency SMS message in format: SOS-{TYPE}-{GEOHASH}-{ID}
    
    Args:
        body: SMS message body
        source: Source of the message (default: "SMS")
        
    Returns:
        DecodedIncident: Parsed incident information
        
    Raises:
        SMSDecodeError: If SMS format is invalid or parsing fails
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
        
        return DecodedIncident(
            type=TYPE_MAP[emergency_code],
            lat=lat,
            lng=lng,
            source=source,
            geohash=geohash,
            incident_id=incident_id
        )
        
    except SMSDecodeError:
        raise
    except Exception as e:
        raise SMSDecodeError(f"SMS decode failed: {e}")

def validate_sms_format(body: str) -> bool:
    """
    Validate if SMS message follows the expected emergency format
    
    Args:
        body: SMS message body
        
    Returns:
        bool: True if format is valid, False otherwise
    """
    try:
        decode_sms(body)
        return True
    except SMSDecodeError:
        return False