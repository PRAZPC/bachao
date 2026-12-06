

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
    def __init__(self, type: str, lat: float, lng: float, source: str = "SMS", geohash: str = None, incident_id: str = None, kind_code: str = None):
        self.type = type
        self.lat = lat
        self.lng = lng
        self.source = source
        self.geohash = geohash
        self.incident_id = incident_id
        self.kind_code = kind_code

def decode_geohash(geohash: str) -> tuple[float, float]:
    """
    Decode geohash string back to latitude and longitude coordinates
    Proper implementation replacing the placeholder
    """
    BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz'
    
    if not geohash:
        raise ValueError("Geohash cannot be empty")
    
    lat_range = [-90.0, 90.0]
    lng_range = [-180.0, 180.0]
    even = True  # Start with longitude
    
    for char in geohash:
        if char.lower() not in BASE32:
            raise ValueError(f"Invalid geohash character: {char}")
            
        idx = BASE32.index(char.lower())
        
        # Process each of the 5 bits in the base32 character
        for i in range(4, -1, -1):
            bit = (idx >> i) & 1
            
            if even:
                # Process longitude
                mid = (lng_range[0] + lng_range[1]) / 2
                if bit == 1:
                    lng_range[0] = mid
                else:
                    lng_range[1] = mid
            else:
                # Process latitude
                mid = (lat_range[0] + lat_range[1]) / 2
                if bit == 1:
                    lat_range[0] = mid
                else:
                    lat_range[1] = mid
                    
            even = not even
    
    # Return center point of final ranges
    latitude = (lat_range[0] + lat_range[1]) / 2
    longitude = (lng_range[0] + lng_range[1]) / 2
    
    return latitude, longitude

def decode_sms(body: str, source: str = "SMS") -> DecodedIncident:
    """
    Decode emergency SMS message in format: SOS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]
    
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
        # Optional kind code: exactly two letters or digits, always after the ID.
        # What a code means is in backend/services/sub_types.py; this package returns the raw code.
        kind_code = parts[4] if len(parts) > 4 and len(parts[4]) == 2 and parts[4].isascii() and parts[4].isalnum() else None
        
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
            incident_id=incident_id,
            kind_code=kind_code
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