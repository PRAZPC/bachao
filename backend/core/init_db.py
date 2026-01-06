"""
Database initialization script
Run this to create all database tables
"""
from core.database import engine, Base
from model.database_models import User, Guardian, Incident, GuardianResponse, RegistrationSession

def init_database():
    """Create all database tables"""
    print("Creating database tables...")
    Base.metadata.create_all(bind=engine)
    print("Database tables created successfully!")

if __name__ == "__main__":
    init_database()