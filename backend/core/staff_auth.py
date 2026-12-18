"""Access control for the staff dashboard: only active ADMIN and DISPATCHER users get in."""
from typing import Optional

from fastapi import Depends, HTTPException, Request
import jwt
from jwt import InvalidTokenError
from sqlalchemy.orm import Session

from core.config import settings
from core.database import get_db

COOKIE_NAME = "bachao_staff_session"
SESSION_HOURS = 8
LOGIN_PATH = settings.API_PREFIX + "/staff/login"


def is_staff(user) -> bool:
    from model.database_models import UserRole
    return user.is_active is not False and user.role in (UserRole.ADMIN, UserRole.DISPATCHER)


def _token_from_request(request: Request) -> Optional[str]:
    auth = request.headers.get("Authorization")
    if auth:
        parts = auth.split()
        if len(parts) == 2 and parts[0].lower() == "bearer":
            return parts[1]
    return request.cookies.get(COOKIE_NAME)


def _not_signed_in(request: Request) -> HTTPException:
    # A browser opening a page is sent to the sign-in form; API and fetch() calls get a plain 401.
    if request.method == "GET" and "text/html" in request.headers.get("accept", ""):
        return HTTPException(status_code=303, detail="Sign-in required", headers={"Location": LOGIN_PATH})
    return HTTPException(
        status_code=401,
        detail="Staff sign-in required",
        headers={"WWW-Authenticate": "Bearer"},
    )


def require_staff(request: Request, db: Session = Depends(get_db)):
    from model.database_models import User

    token = _token_from_request(request)
    if not token:
        raise _not_signed_in(request)
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        user_id = int(payload.get("sub"))
    except (InvalidTokenError, TypeError, ValueError):
        raise _not_signed_in(request)
    user = db.query(User).filter(User.id == user_id).first()
    if user is None:
        raise _not_signed_in(request)
    if not is_staff(user):
        raise HTTPException(status_code=403, detail="Staff access only")
    return user
