# SMS Ingest Service
Handles incoming SMS from Android/GSM/SMPP adapters.

## Gateway phone setup

The gateway is an Android phone with a SIM that forwards each SOS text to the backend.

- Request: `POST /api/sms/ingress`, JSON body `{"sender": "<number>", "body": "<message text>"}`.
- Header: `X-SMS-Secret`, equal to `SMS_INGRESS_SECRET` on the server.
- A repeat of the same text within one hour answers `"status": "duplicate"` and creates nothing.
- The app must send its texts to the gateway number: set `EXPO_PUBLIC_SMS_FORWARDING_RECEIVER` (a plain phone number such as `+977XXXXXXXXXX`).
  If it is missing or not a phone number, the app refuses to open the text and shows the real emergency number instead.
- Test without a phone (from `backend/`): `./venv/bin/python services/sms-ingest/send_test_sms.py --dry-run`.
  Without `--dry-run` it creates a real incident.

### Tested setup

- App: "Incoming SMS to URL forwarder" (open source, F-Droid or GitHub releases).
- Rule: sender `*`, text filter `(?i)^\s*(SMS|SOS)-`, local network mode on.
- JSON template: `{"sender":"%from%","body":"%text%"}`; header `X-SMS-Secret`.
- Backend in WSL: the phone reached it through a temporary Windows port proxy and firewall rule on port 8000.
  Remove both after testing: the development login codes are reachable while the port is open.
