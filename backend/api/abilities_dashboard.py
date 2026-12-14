from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse
from pathlib import Path

from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session
from core.database import get_db
from core.staff_auth import require_staff
from api.dashboard import require_admin
from services import ability_service as abilities
from services.ability_service import AbilityError

router = APIRouter(dependencies=[Depends(require_staff)])
templates = Jinja2Templates(directory=Path(__file__).resolve().parents[1] / "template")

PAGE = "/api/backend-dashboard/abilities"


def params_from_form(key: str, getlist, get) -> dict:
    """Read an ability's parameters from form fields named p_<parameter>."""
    spec = abilities.ABILITIES.get(key)
    if spec is None:
        raise AbilityError(400, "Unknown ability '%s'" % key)
    params = {}
    for name, p in spec["params"].items():
        if p["kind"] == "multi":
            params[name] = list(getlist("p_" + name))
        else:
            raw = str(get("p_" + name, "") or "").strip()
            if raw != "":
                params[name] = raw
    return params


@router.get("/backend-dashboard/abilities", response_class=HTMLResponse)
async def abilities_page(request: Request, db: Session = Depends(get_db), staff=Depends(require_staff)):
    """Emergency abilities of organization types, roles and single organizations (admin only)"""
    require_admin(staff)
    return templates.TemplateResponse(request, "abilities_dashboard.html", abilities.dashboard_context(db))


@router.post("/backend-dashboard/abilities")
async def abilities_action(request: Request, db: Session = Depends(get_db), staff=Depends(require_staff)):
    require_admin(staff)
    form = await request.form()
    action = form.get("action", "")
    actor = getattr(staff, "id", None)
    key = form.get("ability_key", "")
    try:
        if action == "add_type":
            abilities.add_type(db, form.get("name", ""), actor)
        elif action == "set_type_ability":
            abilities.set_type_ability(db, int(form.get("type_id")), key, params_from_form(key, form.getlist, form.get), actor)
        elif action == "remove_type_ability":
            abilities.remove_type_ability(db, int(form.get("type_id")), key, actor)
        elif action == "add_role":
            abilities.add_role(db, form.get("name", ""), actor)
        elif action == "set_role_abilities":
            abilities.set_role_abilities(db, int(form.get("role_id")), form.getlist("abilities"), actor)
        elif action == "rename_role":
            abilities.rename_role(db, int(form.get("role_id")), form.get("name", ""), actor)
        elif action == "delete_role":
            abilities.delete_role(db, int(form.get("role_id")), actor)
        elif action == "set_org_override":
            org_id = int(form.get("organization_id"))
            mode = form.get("mode", "inherit")
            if mode == "inherit":
                abilities.clear_org_override(db, org_id, key, actor)
            elif mode in ("grant", "deny"):
                abilities.set_org_override(db, org_id, key, mode == "grant", params_from_form(key, form.getlist, form.get), actor)
            else:
                raise HTTPException(status_code=400, detail="Unknown mode")
        else:
            raise HTTPException(status_code=400, detail="Unknown action")
    except AbilityError as e:
        raise HTTPException(status_code=e.status_code, detail=e.message)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="The form was incomplete")
    return RedirectResponse(PAGE, status_code=303)
