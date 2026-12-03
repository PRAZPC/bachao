"""Send a simulated SOS text to the SMS ingress route, as the gateway phone would.

The shared secret is read from the SMS_INGRESS_SECRET environment variable and is never printed.
This creates a real incident in the database of the server it is sent to.
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from core.geohash import encode_geohash  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8000/api/sms/ingress")
    parser.add_argument("--sender", default="+9779800000000")
    parser.add_argument("--type", default="M", choices=list("MPFGNA"))
    parser.add_argument("--lat", type=float, default=27.7)
    parser.add_argument("--lng", type=float, default=85.32)
    parser.add_argument("--ref", default=None, help="reuse an ID to simulate a repeated delivery")
    parser.add_argument("--dry-run", action="store_true", help="show the message without sending it")
    args = parser.parse_args()

    reference = args.ref or uuid.uuid4().hex[:6].upper()
    body = f"SMS-{args.type}-{encode_geohash(args.lat, args.lng, 10)}-{reference}"
    print("message:", body)
    if args.dry_run:
        return 0

    headers = {"Content-Type": "application/json"}
    secret = os.environ.get("SMS_INGRESS_SECRET", "")
    if secret:
        headers["X-SMS-Secret"] = secret
    data = json.dumps({"sender": args.sender, "body": body}).encode()
    try:
        with urllib.request.urlopen(urllib.request.Request(args.url, data=data, headers=headers), timeout=10) as reply:
            print(reply.status, reply.read().decode())
    except urllib.error.HTTPError as error:
        print(error.code, error.read().decode())
        return 1
    except urllib.error.URLError as error:
        print("could not reach the server:", error.reason)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
