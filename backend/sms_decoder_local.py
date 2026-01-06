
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


def extract_sender_info(body: str) -> tuple[str, str | None]:
    """
    Extract sender information and clean message body
    
    Args:
        body: Raw SMS message body
        
    Returns:
        tuple: (cleaned_body, sender_phone_number)
    """
    # Look for sender information in format "FROM : +phone_number"
    lines = body.strip().split('\n')
    sender = None
    message_lines = []
    
    for line in lines:
        line = line.strip()
        line_upper = line.upper()
        if line_upper.startswith("FROM :") or line_upper.startswith("FROM:"):
            # Extract phone number
            sender = line.split(":", 1)[1].strip()
        elif line:  # Non-empty line that's not sender info
            message_lines.append(line)
    
    # If no separate lines found but body contains "FROM :", handle inline format
    if not message_lines and sender is None:
        # Handle format like "From : +9779816363619\nSOS-M-AAB-CCD"
        if "FROM :" in body.upper():
            parts = body.split('\n', 1)
            if len(parts) >= 2:
                # First line contains sender info
                sender_line = parts[0].strip()
                if sender_line.upper().startswith("FROM :"):
                    sender = sender_line.split(":", 1)[1].strip()
                    cleaned_body = parts[1].strip()
                else:
                    cleaned_body = body
            else:
                # Single line format - look for FROM : pattern within the line
                upper_body = body.upper()
                if "FROM :" in upper_body:

                    from_idx = upper_body.find("FROM :")
                    after_from = body[from_idx + 6:].strip()  # Skip "FROM :"

                    phone_parts = after_from.split()
                    if phone_parts:
                        sender = phone_parts[0]

                        cleaned_body = ' '.join(phone_parts[1:]) if len(phone_parts) > 1 else ""
                    else:
                        cleaned_body = body
                else:
                    cleaned_body = body
        else:
            cleaned_body = body
    else:

        cleaned_body = ' '.join(message_lines) if message_lines else body
    
    return cleaned_body, sender


def decode_sms(body: str, source: str = "SMS") -> Incident:
    """
    Decode emergency SMS message in formats: 
    - SOS-{TYPE}-{GEOHASH}-{ID}
    - SMS-{TYPE}-{GEOHASH}-{ID}
    
    Also handles messages with sender information like:
    FROM : +9779812312418
    SMS-M-AAB-CC
    
    Args:
        body: SMS message body
        source: Source of the message (default: "SMS")
        
    Returns:
        Incident: Backend incident model
        
    Raises:
        ValueError: If SMS format is invalid or parsing fails
    """
    try:

        print("=" * 60)
        print("SMS DECODER - INCOMING MESSAGE")
        print("=" * 60)
        print(f"RAW MESSAGE BODY:\n{repr(body)}")
        print(f"RAW MESSAGE (readable):\n{body}")
        print("-" * 40)
        

        cleaned_body, sender = extract_sender_info(body)
        
        print(f"EXTRACTED SENDER: {sender}")
        print(f"CLEANED BODY: {repr(cleaned_body)}")
        print(f"CLEANED BODY (readable): {cleaned_body}")
        print("-" * 40)
        

        cleaned_body = cleaned_body.strip().upper()
        

        parts = cleaned_body.split("-")
        
        print(f"MESSAGE PARTS: {parts}")

        if len(parts) < 3 or parts[0] not in ["SOS", "SMS"]:
            print(f"VALIDATION FAILED: Invalid format")
            print(f"   Expected: SOS-TYPE-GEOHASH-ID or SMS-TYPE-GEOHASH-ID")
            print(f"   Got: {cleaned_body}")
            print("=" * 60)
            raise SMSDecodeError(f"Invalid emergency format. Expected: SOS-TYPE-GEOHASH-ID or SMS-TYPE-GEOHASH-ID, got: {cleaned_body}")
        
        # Extract components
        prefix = parts[0]  # SOS or SMS
        emergency_code = parts[1]
        geohash = parts[2]
        incident_id = parts[3] if len(parts) > 3 else None
        
        print(f"PARSED COMPONENTS:")
        print(f"   Prefix: {prefix}")
        print(f"   Emergency Code: {emergency_code}")
        print(f"   Geohash: {geohash}")
        print(f"   Incident ID: {incident_id}")
        
        # Validate emergency type
        if emergency_code not in TYPE_MAP:
            print(f" VALIDATION FAILED: Unknown emergency type '{emergency_code}'")
            print(f"   Valid types: {list(TYPE_MAP.keys())}")
            print("=" * 60)
            raise SMSDecodeError(f"Unknown emergency type: {emergency_code}. Valid types: {list(TYPE_MAP.keys())}")
        
        # Validate geohash (basic check)
        if not geohash or len(geohash) < 3:
            print(f"VALIDATION FAILED: Invalid geohash '{geohash}'")
            print("=" * 60)
            raise SMSDecodeError(f"Invalid geohash: {geohash}")
        

        lat, lng = decode_geohash(geohash)
        
        print(f"PARSING SUCCESSFUL:")
        print(f"   Type: {TYPE_MAP[emergency_code]}")
        print(f"   Coordinates: ({lat}, {lng})")
        print(f"   Sender: {sender}")
        print("=" * 60)
        

        incident = Incident(
            type=TYPE_MAP[emergency_code],
            lat=lat,
            lng=lng,
            source=source,
            sender=sender  # Include sender info if available
        )
        
        print(f"INCIDENT CREATED: {incident.id}")
        print("=" * 60)
        
        return incident
        
    except SMSDecodeError as e:
        raise ValueError(f"SMS decode failed: {e}")
    except Exception as e:
        raise ValueError(f"Unexpected error during SMS decode: {e}")