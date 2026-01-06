"""
Geohash implementation for accurate latitude/longitude decoding in Python backend.
Matches the frontend TypeScript implementation for consistency.
"""

BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz'

def decode_geohash(geohash: str) -> tuple[float, float]:
    """
    Decode geohash string back to latitude and longitude coordinates
    
    Args:
        geohash: Geohash string to decode
        
    Returns:
        Tuple of (latitude, longitude) as floats
        
    Raises:
        ValueError: If geohash contains invalid characters
    """
    if not geohash:
        raise ValueError("Geohash cannot be empty")
    
    lat_range = [-90.0, 90.0]
    lng_range = [-180.0, 180.0]
    even = True  # Start with longitude
    
    for char in geohash:
        if char not in BASE32:
            raise ValueError(f"Invalid geohash character: {char}")
            
        idx = BASE32.index(char)
        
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

def encode_geohash(lat: float, lng: float, precision: int = 10) -> str:
    """
    Encode latitude and longitude into geohash string
    
    Args:
        lat: Latitude (-90 to 90)
        lng: Longitude (-180 to 180) 
        precision: Number of characters in geohash (default: 10)
        
    Returns:
        Geohash string
        
    Raises:
        ValueError: If coordinates are out of valid range
    """
    if not -90 <= lat <= 90:
        raise ValueError(f"Invalid latitude: {lat}. Must be between -90 and 90")
    if not -180 <= lng <= 180:
        raise ValueError(f"Invalid longitude: {lng}. Must be between -180 and 180")
        
    lat_range = [-90.0, 90.0]
    lng_range = [-180.0, 180.0]
    geohash = ""
    bits = 0
    bit = 0
    even = True  # Start with longitude
    
    while len(geohash) < precision:
        if even:
            # Process longitude
            mid = (lng_range[0] + lng_range[1]) / 2
            if lng >= mid:
                bits = (bits << 1) + 1
                lng_range[0] = mid
            else:
                bits = bits << 1
                lng_range[1] = mid
        else:
            # Process latitude
            mid = (lat_range[0] + lat_range[1]) / 2
            if lat >= mid:
                bits = (bits << 1) + 1
                lat_range[0] = mid
            else:
                bits = bits << 1
                lat_range[1] = mid
                
        even = not even
        bit += 1
        
        if bit == 5:
            geohash += BASE32[bits]
            bits = 0
            bit = 0
            
    return geohash

def get_geohash_precision(length: int) -> dict:
    """
    Get approximate error bounds for different geohash lengths
    
    Args:
        length: Length of geohash string
        
    Returns:
        Dictionary with lat_error, lng_error, and description
    """
    precisions = {
        6: {"lat_error": 0.61, "lng_error": 1.19, "description": "±610m latitude, ±1.19km longitude"},
        7: {"lat_error": 0.076, "lng_error": 0.15, "description": "±76m latitude, ±150m longitude"},
        8: {"lat_error": 0.019, "lng_error": 0.019, "description": "±19m latitude, ±19m longitude"},
        9: {"lat_error": 0.0024, "lng_error": 0.0024, "description": "±2.4m latitude, ±2.4m longitude"},
        10: {"lat_error": 0.0006, "lng_error": 0.0006, "description": "±60cm latitude, ±60cm longitude"}
    }
    
    return precisions.get(length, precisions[8])