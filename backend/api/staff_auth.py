"""Staff sign-in for the dashboard pages: phone + OTP, then a short-lived HttpOnly cookie."""
from datetime import timedelta

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from sqlalchemy.orm import Session

from core.auth import create_access_token
from core.config import settings
from core.database import get_db
from core.dev_otp import otp_matches, LOGIN_OTP
from core.phone import canonicalize_phone
from core.staff_auth import COOKIE_NAME, SESSION_HOURS, is_staff
from services.user_service import UserService

router = APIRouter()

LOGIN_PAGE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Staff sign-in - Bachao</title>
<style>body{font-family:system-ui,sans-serif;background:#f8fafc;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}form{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px;width:320px}h1{font-size:20px;margin:0 0 16px}label{display:block;font-size:13px;margin:12px 0 4px;color:#475569}input{width:100%;box-sizing:border-box;padding:9px;border:1px solid #cbd5e1;border-radius:8px}button{margin-top:18px;width:100%;padding:10px;background:#dc2626;color:#fff;border:0;border-radius:8px;font-weight:600;cursor:pointer}.err{color:#b91c1c;font-size:13px;margin:0 0 8px}</style></head>
<body><form method="post" action="__ACTION__"><h1>Bachao staff sign-in</h1>__NOTE__<label>Phone number</label><input name="phone_number" type="tel" required autocomplete="tel"><label>One-time code</label><input name="otp" type="password" inputmode="numeric" required autocomplete="one-time-code"><button type="submit">Sign in</button></form></body></html>"""


def _page(error: str = "") -> str:
    note = '<p class="err">' + error + "</p>" if error else ""
    return LOGIN_PAGE.replace("__ACTION__", settings.API_PREFIX + "/staff/login").replace("__NOTE__", note)


@router.get("/staff/login", response_class=HTMLResponse)
async def staff_login_page():
    return HTMLResponse(_page())


@router.post("/staff/login")
async def staff_login(
    request: Request,
    phone_number: str = Form(...),
    otp: int = Form(...),
    db: Session = Depends(get_db),
):
    user = None
    try:
        if otp_matches(otp, LOGIN_OTP):
            user = UserService.authenticate_user_by_phone(canonicalize_phone(phone_number), db)
    except ValueError:
        user = None
    # One answer for every failure (bad code, unknown phone, not staff, inactive).
    if user is None or not is_staff(user):
        return HTMLResponse(_page("Sign-in failed."), status_code=401)

    token = create_access_token({"sub": str(user.id)}, timedelta(hours=SESSION_HOURS))
    response = RedirectResponse(url=settings.API_PREFIX + "/backend-dashboard", status_code=303)
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=SESSION_HOURS * 3600,
        httponly=True,
        samesite="strict",
        secure=request.url.scheme == "https",
        path=settings.API_PREFIX,
    )
    return response


@router.post("/staff/logout")
async def staff_logout():
    response = RedirectResponse(url=settings.API_PREFIX + "/staff/login", status_code=303)
    response.delete_cookie(COOKIE_NAME, path=settings.API_PREFIX)
    return response
