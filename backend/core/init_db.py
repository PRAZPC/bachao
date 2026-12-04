"""
Database initialization script
Run this to create all database tables
"""
from sqlalchemy import inspect, text
from core.database import engine, Base
from model.database_models import (
    User, Guardian, Incident, GuardianResponse, RegistrationSession,
    Organization, OrganizationMember, OrganizationEvent,
)
from model.ability_models import OrganizationType  # noqa: F401  (registers the ability tables)

NEW_INCIDENT_COLUMNS = {
    "location_accuracy_m": "FLOAT",
    "location_age_s": "INTEGER",
    "location_confidence": "VARCHAR(16)",
    "search_radius_m": "INTEGER",
}


def ensure_incident_location_columns(bind):
    """Add the location quality columns to an existing incidents table.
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


def init_database():
    """Create all database tables"""
    print("Creating database tables...")
    Base.metadata.create_all(bind=engine)
    added = ensure_incident_location_columns(engine)
    if added:
        print("Added incident location columns:", ", ".join(added))
    from sqlalchemy.orm import Session
    from services.ability_service import seed_defaults
    with Session(engine) as db:
        seed_defaults(db)
    print("Database tables created successfully!")

if __name__ == "__main__":
    init_database()