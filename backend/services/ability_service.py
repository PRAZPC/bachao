"""Organization emergency abilities.

What an approved organization may do in an emergency is data that staff edit on the dashboard:
  effective abilities of an organization = its type's defaults, then its own grants or denials;
  a member may use an ability only if their role includes it; anything not granted is denied.
The abilities themselves (what each one means and which parameters it takes) are defined in
ABILITIES below, because someone has to write what the action does. Adding a new kind of action
needs code once; after that it is attached, tuned and removed from the dashboard.
"""
import json
import logging
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session
from model.database_models import Organization, OrganizationStage, IncidentType
from model.ability_models import (
    OrganizationType, TypeAbility, OrganizationRole, RoleAbility,
    OrganizationAbilityOverride, AbilityAuditLog,
)

logger = logging.getLogger("bachao.abilities")

MAX_TYPE_NAME = 100
MAX_ROLE_NAME = 20

INCIDENT_TYPE_CHOICES = [t.value for t in IncidentType]
STATUS_CHOICES = ["in_progress", "resolved", "cancelled"]

# Parameter kinds: "multi" (pick from choices) and "int" (whole number within min..max).
ABILITIES = {
    "receive_alerts": {
        "label": "Receive emergency alerts",
        "description": "Get the type, position and id of new incidents at once, and list active incidents.",
        "params": {
            "incident_types": {
                "kind": "multi", "label": "Incident types (none ticked means all types)",
                "choices": INCIDENT_TYPE_CHOICES, "default": [],
            },
        },
    },
    "view_incident_details": {
        "label": "See incident details",
        "description": "See who reported an incident and the description.",
        "params": {},
    },
    "update_incident_status": {
        "label": "Update incident status",
        "description": "Mark incidents in progress, resolved or cancelled. Needs 'Receive emergency alerts' too: an organization only updates incidents it can see.",
        "params": {
            "allowed_statuses": {
                "kind": "multi", "label": "Statuses it may set",
                "choices": STATUS_CHOICES, "default": ["in_progress", "resolved"],
            },
        },
    },
    "manage_members": {
        "label": "Manage members",
        "description": "Add and remove members of the organization by phone number. The organization's owner can always do this.",
        "params": {},
    },
}


class AbilityError(Exception):
    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def _norm(text) -> str:
    return " ".join((text or "").lower().split())


def _clean_name(value, label: str, max_len: int) -> str:
    value = " ".join((value or "").split())
    if not value:
        raise AbilityError(400, "%s is required" % label)
    if len(value) > max_len:
        raise AbilityError(400, "%s must be at most %d characters" % (label, max_len))
    return value


def validate_params(key: str, params) -> dict:
    """Check parameters against the ability's declaration; missing ones get their default."""
    spec = ABILITIES.get(key)
    if spec is None:
        raise AbilityError(400, "Unknown ability '%s'" % key)
    params = params or {}
    unknown = set(params) - set(spec["params"])
    if unknown:
        raise AbilityError(400, "Unknown parameter(s) for %s: %s" % (key, ", ".join(sorted(unknown))))
    clean = {}
    for name, p in spec["params"].items():
        value = params.get(name, p["default"])
        if p["kind"] == "multi":
            if not isinstance(value, (list, tuple)):
                raise AbilityError(400, "%s must be a list" % p["label"])
            bad = [v for v in value if v not in p["choices"]]
            if bad:
                raise AbilityError(400, "%s: unknown value(s) %s" % (p["label"], ", ".join(map(str, bad))))
            clean[name] = [c for c in p["choices"] if c in value]
        elif p["kind"] == "int":
            try:
                number = int(value)
            except (TypeError, ValueError):
                raise AbilityError(400, "%s must be a whole number" % p["label"])
            if number < p["min"] or number > p["max"]:
                raise AbilityError(400, "%s must be between %d and %d" % (p["label"], p["min"], p["max"]))
            clean[name] = number
        else:
            raise AbilityError(500, "Unsupported parameter kind '%s'" % p["kind"])
    return clean


def _load(params_json, key: str) -> dict:
    """Stored parameters, tolerant of old data: anything invalid falls back to the defaults."""
    try:
        data = json.loads(params_json or "{}")
        if not isinstance(data, dict):
            data = {}
    except ValueError:
        data = {}
    try:
        return validate_params(key, data)
    except AbilityError:
        return validate_params(key, {})


def _dump(value):
    return None if value is None else json.dumps(value, sort_keys=True)


def _audit(db: Session, actor_id, action: str, subject: str, old, new):
    db.add(AbilityAuditLog(actor_id=actor_id, action=action, subject=subject[:200],
                           old_value=_dump(old), new_value=_dump(new)))


# ---- Reading: what may an organization or a member do ---------------------------------------

def _type_for(org: Organization, db: Session) -> Optional[OrganizationType]:
    key = _norm(org.organization_type)
    for t in db.query(OrganizationType).filter(OrganizationType.is_active == True).all():
        if _norm(t.name) == key:
            return t
    return None


def effective_abilities(org: Organization, db: Session) -> Dict[str, dict]:
    """{ability key: parameters}. Only approved organizations have any."""
    if org.stage != OrganizationStage.APPROVED:
        return {}
    result: Dict[str, dict] = {}
    org_type = _type_for(org, db)
    if org_type is not None:
        for row in db.query(TypeAbility).filter(TypeAbility.type_id == org_type.id).all():
            if row.ability_key in ABILITIES:
                result[row.ability_key] = _load(row.params_json, row.ability_key)
    for ov in db.query(OrganizationAbilityOverride).filter(OrganizationAbilityOverride.organization_id == org.id).all():
        if ov.ability_key not in ABILITIES:
            continue
        if ov.granted:
            result[ov.ability_key] = _load(ov.params_json, ov.ability_key)
        else:
            result.pop(ov.ability_key, None)
    return result


def role_ability_map(db: Session) -> Dict[str, set]:
    names = {r.id: r.name for r in db.query(OrganizationRole).all()}
    result = {name: set() for name in names.values()}
    for ra in db.query(RoleAbility).all():
        name = names.get(ra.role_id)
        if name is not None and ra.ability_key in ABILITIES:
            result[name].add(ra.ability_key)
    return result


def member_abilities(user_id: int, db: Session) -> List[Tuple[Organization, Dict[str, dict]]]:
    """For each approved organization the user is an active member of: what their role may use there."""
    from model.database_models import OrganizationMember
    role_map = role_ability_map(db)
    found = []
    links = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == user_id, OrganizationMember.is_active == True
    ).order_by(OrganizationMember.id).all()
    for link in links:
        org = link.organization
        if org is None:
            continue
        keys = role_map.get(link.role, set())
        allowed = {k: v for k, v in effective_abilities(org, db).items() if k in keys}
        if allowed:
            found.append((org, allowed))
    return found


def can_manage_members(org: Organization, user_id: int, db: Session) -> bool:
    """The owner always may, so an organization can never lock itself out. Another member may if their
    role has manage_members and the (approved) organization has it, from its type or a grant."""
    from model.database_models import OrganizationMember
    if org.owner_id == user_id:
        return True
    if "manage_members" not in effective_abilities(org, db):
        return False
    role_map = role_ability_map(db)
    links = db.query(OrganizationMember).filter(
        OrganizationMember.organization_id == org.id,
        OrganizationMember.user_id == user_id,
        OrganizationMember.is_active == True,
    ).all()
    return any("manage_members" in role_map.get(link.role, set()) for link in links)


def acting_membership(user_id: int, db: Session, organization_id: int | None = None) -> Optional[Tuple[Organization, Dict[str, dict]]]:
    """The organization a member acts for when they belong to several: the first one (by membership order)
    whose role can receive alerts by default. An explicit workspace must independently grant access."""
    for org, abilities in member_abilities(user_id, db):
        if (organization_id is None or org.id == organization_id) and "receive_alerts" in abilities:
            return org, abilities
    return None


def alert_targets(incident_type_value: str, db: Session) -> List[Tuple[Organization, List[int]]]:
    """Organizations to alert for an incident type, with the user ids of the members who may receive it."""
    role_map = role_ability_map(db)
    targets = []
    orgs = db.query(Organization).filter(Organization.stage == OrganizationStage.APPROVED).order_by(Organization.id).all()
    for org in orgs:
        alert = effective_abilities(org, db).get("receive_alerts")
        if alert is None:
            continue
        types = alert.get("incident_types") or []
        if types and incident_type_value not in types:
            continue
        ids = []
        for m in org.members:
            if not m.is_active or m.user is None or m.user.is_active is False:
                continue
            if "receive_alerts" in role_map.get(m.role, set()):
                ids.append(m.user_id)
        if ids:
            targets.append((org, ids))
    return targets


# ---- Changing: staff actions, all audited ----------------------------------------------------

def add_type(db: Session, name, actor_id) -> OrganizationType:
    name = _clean_name(name, "Type name", MAX_TYPE_NAME)
    if any(_norm(t.name) == _norm(name) for t in db.query(OrganizationType).all()):
        raise AbilityError(409, "That organization type already exists")
    t = OrganizationType(name=name, is_active=True)
    db.add(t)
    _audit(db, actor_id, "type_added", name, None, None)
    db.commit()
    db.refresh(t)
    return t


def set_type_ability(db: Session, type_id: int, key: str, params, actor_id) -> dict:
    t = db.query(OrganizationType).filter(OrganizationType.id == type_id).first()
    if t is None:
        raise AbilityError(404, "Organization type not found")
    clean = validate_params(key, params)
    row = db.query(TypeAbility).filter(TypeAbility.type_id == t.id, TypeAbility.ability_key == key).first()
    old = _load(row.params_json, key) if row else None
    if row:
        row.params_json = json.dumps(clean)
    else:
        db.add(TypeAbility(type_id=t.id, ability_key=key, params_json=json.dumps(clean)))
    _audit(db, actor_id, "type_ability_set", "%s / %s" % (t.name, key), old, clean)
    db.commit()
    return clean


def remove_type_ability(db: Session, type_id: int, key: str, actor_id) -> None:
    t = db.query(OrganizationType).filter(OrganizationType.id == type_id).first()
    if t is None:
        raise AbilityError(404, "Organization type not found")
    row = db.query(TypeAbility).filter(TypeAbility.type_id == t.id, TypeAbility.ability_key == key).first()
    if row is None:
        raise AbilityError(404, "That type does not have this ability")
    old = _load(row.params_json, key) if key in ABILITIES else None
    db.delete(row)
    _audit(db, actor_id, "type_ability_removed", "%s / %s" % (t.name, key), old, None)
    db.commit()


def add_role(db: Session, name, actor_id) -> OrganizationRole:
    name = _clean_name(name, "Role name", MAX_ROLE_NAME).lower()
    if db.query(OrganizationRole).filter(OrganizationRole.name == name).first():
        raise AbilityError(409, "That role already exists")
    role = OrganizationRole(name=name)
    db.add(role)
    _audit(db, actor_id, "role_added", name, None, None)
    db.commit()
    db.refresh(role)
    return role


def set_role_abilities(db: Session, role_id: int, keys, actor_id) -> List[str]:
    role = db.query(OrganizationRole).filter(OrganizationRole.id == role_id).first()
    if role is None:
        raise AbilityError(404, "Role not found")
    keys = sorted(set(keys or []))
    bad = [k for k in keys if k not in ABILITIES]
    if bad:
        raise AbilityError(400, "Unknown ability: %s" % ", ".join(bad))
    rows = db.query(RoleAbility).filter(RoleAbility.role_id == role.id).all()
    old = sorted(r.ability_key for r in rows)
    for r in rows:
        db.delete(r)
    db.flush()
    for k in keys:
        db.add(RoleAbility(role_id=role.id, ability_key=k))
    _audit(db, actor_id, "role_abilities_set", role.name, old, keys)
    db.commit()
    return keys


def rename_role(db: Session, role_id: int, new_name, actor_id) -> OrganizationRole:
    """Rename a role; members who have it keep it under the new name. The owner role cannot be renamed."""
    from model.database_models import OrganizationMember
    role = db.query(OrganizationRole).filter(OrganizationRole.id == role_id).first()
    if role is None:
        raise AbilityError(404, "Role not found")
    if role.name == "owner":
        raise AbilityError(400, "The owner role cannot be renamed")
    new = _clean_name(new_name, "Role name", MAX_ROLE_NAME).lower()
    if new == role.name:
        return role
    if db.query(OrganizationRole).filter(OrganizationRole.name == new).first():
        raise AbilityError(409, "That role already exists")
    old = role.name
    moved = db.query(OrganizationMember).filter(OrganizationMember.role == old).update({"role": new})
    role.name = new
    _audit(db, actor_id, "role_renamed", old, {"name": old}, {"name": new, "members_moved": moved})
    db.commit()
    return role


def delete_role(db: Session, role_id: int, actor_id) -> None:
    """Delete a role nobody has. The owner role cannot be deleted."""
    from model.database_models import OrganizationMember
    role = db.query(OrganizationRole).filter(OrganizationRole.id == role_id).first()
    if role is None:
        raise AbilityError(404, "Role not found")
    if role.name == "owner":
        raise AbilityError(400, "The owner role cannot be deleted")
    in_use = db.query(OrganizationMember).filter(OrganizationMember.role == role.name).count()
    if in_use:
        raise AbilityError(409, "%d member(s) still have this role; change them first" % in_use)
    old = sorted(r.ability_key for r in db.query(RoleAbility).filter(RoleAbility.role_id == role.id).all())
    db.query(RoleAbility).filter(RoleAbility.role_id == role.id).delete()
    name = role.name
    db.delete(role)
    _audit(db, actor_id, "role_deleted", name, old, None)
    db.commit()


def set_org_override(db: Session, org_id: int, key: str, granted: bool, params, actor_id) -> None:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if org is None:
        raise AbilityError(404, "Organization not found")
    if key not in ABILITIES:
        raise AbilityError(400, "Unknown ability '%s'" % key)
    clean = validate_params(key, params) if granted else {}
    row = db.query(OrganizationAbilityOverride).filter(
        OrganizationAbilityOverride.organization_id == org.id, OrganizationAbilityOverride.ability_key == key).first()
    old = None if row is None else {"granted": row.granted, "params": _load(row.params_json, key)}
    if row:
        row.granted = bool(granted)
        row.params_json = json.dumps(clean)
    else:
        db.add(OrganizationAbilityOverride(organization_id=org.id, ability_key=key,
                                           granted=bool(granted), params_json=json.dumps(clean)))
    _audit(db, actor_id, "org_override_set", "%s / %s" % (org.name, key), old, {"granted": bool(granted), "params": clean})
    db.commit()


def clear_org_override(db: Session, org_id: int, key: str, actor_id) -> None:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if org is None:
        raise AbilityError(404, "Organization not found")
    row = db.query(OrganizationAbilityOverride).filter(
        OrganizationAbilityOverride.organization_id == org.id, OrganizationAbilityOverride.ability_key == key).first()
    if row is None:
        return
    old = {"granted": row.granted, "params": _load(row.params_json, key) if key in ABILITIES else {}}
    db.delete(row)
    _audit(db, actor_id, "org_override_cleared", "%s / %s" % (org.name, key), old, None)
    db.commit()


def seed_defaults(db: Session) -> None:
    """First start only: starter roles and one organization type. Staff change everything afterwards."""
    if db.query(OrganizationRole).count() == 0:
        starter = {
            "owner": ["receive_alerts", "view_incident_details", "update_incident_status"],
            "dispatcher": ["receive_alerts", "view_incident_details", "update_incident_status"],
            "member": ["receive_alerts", "view_incident_details"],
            "viewer": ["view_incident_details"],
        }
        for name, keys in starter.items():
            role = OrganizationRole(name=name)
            db.add(role)
            db.flush()
            for k in keys:
                db.add(RoleAbility(role_id=role.id, ability_key=k))
            _audit(db, None, "role_seeded", name, None, keys)
    if db.query(OrganizationType).count() == 0:
        t = OrganizationType(name="Medical Center", is_active=True)
        db.add(t)
        db.flush()
        for key, params in (("receive_alerts", {"incident_types": ["Medical", "Accident"]}),
                            ("view_incident_details", {}),
                            ("update_incident_status", {})):
            db.add(TypeAbility(type_id=t.id, ability_key=key, params_json=json.dumps(validate_params(key, params))))
        _audit(db, None, "type_seeded", t.name, None, None)
    db.commit()


# ---- Dashboard data ---------------------------------------------------------------------------

def _fields(key: str, values: dict) -> list:
    out = []
    for name, p in ABILITIES[key]["params"].items():
        out.append({"name": name, "label": p["label"], "kind": p["kind"], "choices": p.get("choices", []),
                    "value": values.get(name, p["default"]), "min": p.get("min"), "max": p.get("max")})
    return out


def _summary(key: str, params: dict) -> str:
    parts = []
    for name, value in params.items():
        parts.append("%s: %s" % (name.replace("_", " "), (", ".join(value) or "all") if isinstance(value, list) else value))
    return "; ".join(parts)


def dashboard_context(db: Session) -> dict:
    abilities = [{"key": k, "label": s["label"], "description": s["description"]} for k, s in ABILITIES.items()]
    types = []
    for t in db.query(OrganizationType).order_by(OrganizationType.id).all():
        have = {ta.ability_key: _load(ta.params_json, ta.ability_key)
                for ta in db.query(TypeAbility).filter(TypeAbility.type_id == t.id).all() if ta.ability_key in ABILITIES}
        rows = [{"key": k, "label": s["label"], "enabled": k in have, "fields": _fields(k, have.get(k, {}))}
                for k, s in ABILITIES.items()]
        types.append({"id": t.id, "name": t.name, "rows": rows})
    role_map = role_ability_map(db)
    roles = [{"id": r.id, "name": r.name, "ability_keys": sorted(role_map.get(r.name, set()))}
             for r in db.query(OrganizationRole).order_by(OrganizationRole.id).all()]
    orgs = []
    for org in db.query(Organization).filter(Organization.stage == OrganizationStage.APPROVED).order_by(Organization.id).all():
        eff = effective_abilities(org, db)
        ovs = {o.ability_key: o for o in db.query(OrganizationAbilityOverride)
               .filter(OrganizationAbilityOverride.organization_id == org.id).all()}
        rows = []
        for k, s in ABILITIES.items():
            ov = ovs.get(k)
            mode = "inherit" if ov is None else ("grant" if ov.granted else "deny")
            values = eff.get(k) if k in eff else {}
            rows.append({"key": k, "label": s["label"], "mode": mode, "fields": _fields(k, values)})
        orgs.append({
            "id": org.id, "name": org.name, "type": org.organization_type,
            "type_matched": _type_for(org, db) is not None,
            "effective": [{"label": ABILITIES[k]["label"], "summary": _summary(k, v)} for k, v in eff.items()],
            "rows": rows,
        })
    known = {_norm(t.name) for t in db.query(OrganizationType).filter(OrganizationType.is_active == True).all()}
    unmatched = sorted({o.organization_type for o in db.query(Organization).filter(Organization.stage != OrganizationStage.REJECTED).all()
                        if _norm(o.organization_type) not in known})
    audit = [{"when": a.created_at.strftime("%Y-%m-%d %H:%M") if a.created_at else "",
              "actor": a.actor_id if a.actor_id is not None else "system",
              "action": a.action, "subject": a.subject, "new": a.new_value or ""}
             for a in db.query(AbilityAuditLog).order_by(AbilityAuditLog.id.desc()).limit(30).all()]
    return {"abilities": abilities, "types": types, "roles": roles, "organizations": orgs,
            "unmatched_types": unmatched, "audit": audit}
