# Bachau Emergency SMS Protocol Specification

## Overview

The Bachau emergency SMS protocol enables emergency reporting through SMS messages in areas with limited connectivity. The protocol uses a standardized format that can be processed by both mobile applications and backend services.

## Message Format

### Standard Format
```
SOS-{TYPE}-{GEOHASH}-{ID}[-{KIND}]
```

The last field `{KIND}` is optional (see component 5). It always comes after the ID, so a message with a kind code always has an ID.

### Components

#### 1. SOS Prefix
- **Required**: Always starts with "SOS"
- **Purpose**: Identifies the message as an emergency report
- **Case**: Uppercase (system normalizes to uppercase)

#### 2. Emergency Type Code
Single character codes for different emergency types:

| Code | Type | Description |
|------|------|-------------|
| `M` | Medical | Medical emergencies, injuries, health crises |
| `P` | Police | Security issues, crimes, law enforcement needed |
| `F` | Fire | Fire emergencies, burning buildings/areas |
| `G` | General | General emergencies not fitting other categories |
| `N` | Natural Disaster | Earthquakes, floods, landslides, weather emergencies |
| `A` | Accident | Traffic accidents, industrial accidents |

#### 3. Geohash
- **Format**: Alphanumeric string (3-12 characters)
- **Purpose**: Encodes geographic location (latitude/longitude)
- **Implementation**: Currently using placeholder encoding (TODO: proper geohash)
- **Fallback**: Kathmandu coordinates (27.6710, 85.3240) for now

#### 4. Incident ID (Optional)
- **Format**: Alphanumeric string (2-8 characters)
- **Purpose**: Unique identifier for incident tracking
- **Generation**: Auto-generated if not provided
- **Case**: Uppercase

#### 5. Kind Code (Optional)
- **Format**: Exactly 2 characters, `0-9` or `A-Z`
- **Purpose**: Names the specific emergency kind inside the type (for example `03` is `medical.cardiac_arrest`) so a receiver can rank the report
- **Position**: Always last, after the ID
- **Table**: Kept in `backend/services/sub_types.py` (the app keeps a copy in `app/data/subTypeCodes.ts`). A code is never changed or reused and new kinds get the next free code. This package only carries the code and does not know its meaning
- **Unknown or missing**: Accepted; the receiver treats the message as having no kind

## Example Messages

### Valid Examples
```
SOS-M-v7mz3-X9          # Medical emergency at location v7mz3, ID X9
SOS-F-abc123-DEF456     # Fire emergency with detailed geohash and ID
SOS-P-xyz789            # Police emergency (auto-generated ID)
SOS-M-v7mz3-X9-03       # Medical emergency, kind code 03 (cardiac arrest)
SOS-N-quick-FLOOD       # Natural disaster with descriptive ID
```

### Invalid Examples
```
HELP-M-v7mz3-X9         # Wrong prefix (should be SOS)
SOS-X-v7mz3-X9          # Invalid emergency type
SOS-M--X9               # Missing geohash
SOS                     # Incomplete format
```

## Character Limits
- **Maximum SMS Length**: 160 characters
- **Typical Message Length**: 15-26 characters (26 with a 10-character geohash, a 6-character ID and a kind code)
- **Component Limits**:
  - SOS: Fixed 3 characters
  - Type: Fixed 1 character
  - Geohash: 3-12 characters (recommended 6-8)
  - ID: 2-8 characters
  - Kind code: 2 characters (optional)
  - Separators: 3 dashes (4 with a kind code)

## Implementation Notes

### Backend (Python)
- **Module**: `packages/sms-core/decode.py`
- **Main Function**: `decode_sms(body, source="SMS")`
- **Returns**: `DecodedIncident` object (with `kind_code`: the raw two-character code, or `None`)
- **Error Handling**: Raises `SMSDecodeError` for invalid formats
- **Note**: The running backend does not import this module. It uses its own decoder, `backend/sms_decoder_local.py`, which also accepts the `SMS` prefix and turns the kind code into a kind name (`sub_type`)

### Frontend (TypeScript)
- **Module**: `packages/sms-core/encode.ts`
- **Main Function**: `encodeSMS(incident: IncidentData)`
- **Returns**: Formatted SMS string; set `kindCode` on the incident data to add the optional kind code
- **Error Handling**: Throws `SMSEncodeError` for invalid data

### Validation
Both implementations include validation for:
- Correct SOS prefix
- Valid emergency type codes
- Proper geohash format
- Message length limits
- Coordinate ranges (latitude: -90 to 90, longitude: -180 to 180)

## Error Handling

### Common Errors
1. **Invalid Format**: Message doesn't follow SOS-TYPE-GEOHASH-ID pattern
2. **Unknown Emergency Type**: Type code not in allowed list
3. **Invalid Geohash**: Empty or too short geohash
4. **Message Too Long**: Exceeds 160 character SMS limit
5. **Invalid Coordinates**: Latitude/longitude out of valid ranges

### Error Responses
- **Python**: `SMSDecodeError` with descriptive message
- **TypeScript**: `SMSEncodeError` with descriptive message
- **Backend API**: HTTP 400 with error details

## Future Enhancements

### Planned Improvements
1. **Proper Geohash Implementation**: Replace placeholder with actual geohash encoding/decoding
2. **Extended Emergency Types**: Add more specific emergency categories
3. **Priority Levels**: Add urgency indicators (e.g., SOS1, SOS2, SOS3)
4. **Multi-language Support**: Support for local language emergency codes
5. **Compression**: Optimize message format for extremely limited SMS scenarios

### Backward Compatibility
- Current format will remain supported
- Messages without a kind code stay valid
- New features will be additive
- Version indicators may be added for future protocol versions

## Testing

### Test Cases
The protocol should be tested with:
- Valid messages of all emergency types
- Invalid formats and error conditions
- Edge cases (minimum/maximum lengths)
- Coordinate boundary conditions
- Case sensitivity handling
- Whitespace normalization

### Integration Testing
- End-to-end SMS flow (mobile → backend → response)
- Cross-platform encoding/decoding consistency
- Error propagation through system layers