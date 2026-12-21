"""
Database initialization script
Run this to create all database tables
"""
from sqlalchemy import inspect, text
from core.database import engine, Base
from model.database_models import (
    User, Guardian, Incident, GuardianResponse, RegistrationSession,
    Organization, OrganizationMember, OrganizationEvent,
    VolunteerApplication, VolunteerDocument, VolunteerEvent,
)
from model.ability_models import OrganizationType  # noqa: F401  (registers the ability tables)
from model.database_models import ReplayExecution, ReplayEvent  # noqa: F401

NEW_INCIDENT_COLUMNS = {
    "location_accuracy_m": "FLOAT",
    "location_age_s": "INTEGER",
    "location_confidence": "VARCHAR(16)",
    "search_radius_m": "INTEGER",
    "resolution_source": "VARCHAR(16)",
}


def ensure_incident_columns(bind):
    """Add the incident metadata columns to an existing incidents table.
    create_all never alters existing tables, so this adds only what is missing.
    Safe to run on every start. Returns the names it added."""
    inspector = inspect(bind)
    if "incidents" not in inspector.get_table_names():
        return []
    existing = {c["name"] for c in inspector.get_columns("incidents")}
    added = []
    with bind.begin() as conn:
        for name, sql_type in NEW_INCIDENT_COLUMNS.items():
            if name not in existing:
                conn.execute(text("ALTER TABLE incidents ADD COLUMN %s %s" % (name, sql_type)))
                added.append(name)
    return added


NEW_APPLICATION_COLUMNS = {
    "organizations": {
        "zone": "VARCHAR(200)",
        "is_public": "BOOLEAN",
        "staff_count": "INTEGER",
        "shift_hours": "VARCHAR(100)",
        "specialization": "VARCHAR(300)",
        "emergency_vehicles": "VARCHAR(300)",
        "additional_details": "TEXT",
        "contact_phone": "VARCHAR(30)",
    },
    "guardians": {
        "alert_radius_km": "INTEGER",
        "rejection_reason": "VARCHAR(500)",
        "organization_name": "VARCHAR(200)",
        "zone": "VARCHAR(200)",
        "shift_preference": "VARCHAR(100)",
        "specialization": "VARCHAR(300)",
    },
}


def ensure_application_detail_columns(bind):
    """Add the application detail columns to existing organizations and guardians tables.
    Safe to run on every start. Returns the 'table.column' names it added."""
    inspector = inspect(bind)
    tables = set(inspector.get_table_names())
    added = []
    with bind.begin() as conn:
        for table, columns in NEW_APPLICATION_COLUMNS.items():
            if table not in tables:
                continue
            existing = {c["name"] for c in inspector.get_columns(table)}
            for name, sql_type in columns.items():
                if name not in existing:
                    conn.execute(text("ALTER TABLE %s ADD COLUMN %s %s" % (table, name, sql_type)))
                    added.append("%s.%s" % (table, name))
    return added


NEW_USER_COLUMNS = {
    "emergency_contact_name": "VARCHAR(100)",
    "emergency_contact_phone": "VARCHAR(20)",
    "blood_group": "VARCHAR(20)",
    "medical_allergies": "TEXT",
    "medical_conditions": "TEXT",
}


def ensure_user_profile_columns(bind):
    """Add the profile form columns to an existing users table.
    Safe to run on every start. Returns the names it added."""
    inspector = inspect(bind)
    if "users" not in inspector.get_table_names():
        return []
    existing = {c["name"] for c in inspector.get_columns("users")}
    added = []
    with bind.begin() as conn:
        for name, sql_type in NEW_USER_COLUMNS.items():
            if name not in existing:
                conn.execute(text("ALTER TABLE users ADD COLUMN %s %s" % (name, sql_type)))
                added.append(name)
    return added


NEW_SEVERITY_COLUMNS = {
    "sub_type": "VARCHAR(40)",
    "severity_score": "INTEGER",
    "severity_level": "VARCHAR(16)",
    "severity_reasons": "TEXT",
    "escalated_at": "DATETIME",
}


def ensure_severity_columns(bind):
    """Add the severity columns to an existing incidents table.
    Safe to run on every start. Returns the names it added."""
    inspector = inspect(bind)
    if "incidents" not in inspector.get_table_names():
        return []
    existing = {c["name"] for c in inspector.get_columns("incidents")}
    added = []
    with bind.begin() as conn:
        for name, sql_type in NEW_SEVERITY_COLUMNS.items():
            if name not in existing:
                conn.execute(text("ALTER TABLE incidents ADD COLUMN %s %s" % (name, sql_type)))
                added.append(name)
    return added


def init_database():
    """Create all database tables"""
    print("Creating database tables...")
    Base.metadata.create_all(bind=engine)
    added = ensure_incident_columns(engine)
    if added:
        print("Added incident metadata columns:", ", ".join(added))
    detail_columns = ensure_application_detail_columns(engine)
    if detail_columns:
        print("Added application detail columns:", ", ".join(detail_columns))
    user_columns = ensure_user_profile_columns(engine)
    if user_columns:
        print("Added user profile columns:", ", ".join(user_columns))
    severity_columns = ensure_severity_columns(engine)
    if severity_columns:
        print("Added incident severity columns:", ", ".join(severity_columns))
    from sqlalchemy.orm import Session
    from services.ability_service import seed_defaults
    with Session(engine) as db:
        seed_defaults(db)
    print("Database tables created successfully!")

if __name__ == "__main__":
    init_database()
