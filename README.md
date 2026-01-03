# Bachau Emergency Governance System

An integrated emergency governance ecosystem with separated frontend and backend components.

## Project Structure

```
bachau-integrated/
├── frontend/                    # React Native (Expo) mobile application
│   ├── app/                    # App screens and navigation
│   ├── components/             # Reusable UI components
│   ├── assets/                 # Images and static files
│   ├── constants/              # App constants and themes
│   ├── hooks/                  # Custom React hooks
│   ├── package.json           # Frontend dependencies
│   └── app.json               # Expo configuration
│
├── backend/                    # FastAPI backend services
│   ├── api/                   # API endpoints
│   │   ├── dispatcher.py      # Emergency dispatch endpoints
│   │   ├── health.py          # Health check endpoints
│   │   ├── sms.py            # SMS service endpoints
│   │   └── sos.py            # SOS emergency endpoints
│   ├── app/                   # Application setup
│   │   ├── main.py           # FastAPI app entry point
│   │   └── __init__.py
│   ├── core/                  # Core configurations
│   │   ├── config.py         # App configuration
│   │   └── security.py       # Security utilities
│   ├── model/                 # Data models
│   │   ├── dispatcher.py     # Dispatcher models
│   │   ├── guardians.py      # Guardian models
│   │   ├── incident.py       # Incident models
│   │   ├── sms.py           # SMS models
│   │   └── sos.py           # SOS models
│   ├── services/              # Business logic services
│   │   ├── decoder.py        # Message decoding service
│   │   ├── dispatcher.py     # Dispatch coordination service
│   │   ├── guardians.py      # Guardian management service
│   │   └── sms-ingest/       # SMS ingestion service
│   ├── ws/                    # WebSocket handlers
│   │   ├── guardians.py      # Guardian WebSocket handlers
│   │   └── incidents.py     # Incident WebSocket handlers
│   ├── requirements.txt       # Python dependencies
│   └── .env                  # Environment variables
│
├── packages/                   # Shared utilities
│   └── sms-core/              # SMS encoding/decoding utilities
│       ├── decode.py          # SMS decoding logic
│       ├── encode.ts          # SMS encoding logic (TypeScript)
│       └── spec.md           # SMS protocol specification
│
├── test_main.http             # API testing file
└── README.md                  # This file
```

## Components

### Frontend (React Native/Expo)
- **Emergency Reporting**: Citizens can report emergencies through the mobile app
- **Real-time Updates**: Live incident tracking and updates
- **Offline Capability**: Works in low-connectivity environments
- **User Authentication**: Phone number verification with OTP

### Backend (FastAPI)
- **API Endpoints**: RESTful services for emergency management
- **WebSocket Support**: Real-time communication for live updates
- **SMS Integration**: Handles SMS-based emergency reports
- **Data Models**: Structured data for incidents, guardians, and dispatchers

### Shared Packages
- **SMS Core**: Encoding/decoding utilities for SMS-based emergency reports
- **Cross-platform Types**: Shared data structures between frontend and backend

## Getting Started

### Backend Setup
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### Frontend Setup
```bash
cd frontend
npm install
npx expo start
```

## API Endpoints
- **Health**: `/health` - Service health check
- **SOS**: `/sos` - Emergency SOS endpoints
- **SMS**: `/sms` - SMS service integration
- **Dispatcher**: `/dispatcher` - Emergency dispatch coordination

## Features
- Decentralized emergency reporting
- Offline-capable operation
- Government channel integration
- Volunteer coordination network
- Real-time incident tracking
- SMS-based reporting for low-connectivity areas