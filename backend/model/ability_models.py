"""Tables for organization emergency abilities. Staff edit these on the dashboard; the abilities
themselves are defined in code (services/ability_service.py)."""
from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.sql import func
from core.database import Base


class OrganizationType(Base):
    """A kind of organization (hospital, fire station, ...). Matched to Organization.organization_type by name."""
    __tablename__ = "organization_types"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class TypeAbility(Base):
    """An ability every organization of a type has by default, with its parameters."""
    __tablename__ = "organization_type_abilities"
    __table_args__ = (UniqueConstraint("type_id", "ability_key", name="uq_type_ability"),)

    id = Column(Integer, primary_key=True, index=True)
    type_id = Column(Integer, ForeignKey("organization_types.id"), nullable=False, index=True)
    ability_key = Column(String(60), nullable=False)
    params_json = Column(Text, nullable=False, default="{}")


class OrganizationRole(Base):
    """A role inside an organization. OrganizationMember.role holds the role name."""
    __tablename__ = "organization_roles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(20), nullable=False, unique=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class RoleAbility(Base):
    __tablename__ = "organization_role_abilities"
    __table_args__ = (UniqueConstraint("role_id", "ability_key", name="uq_role_ability"),)

    id = Column(Integer, primary_key=True, index=True)
    role_id = Column(Integer, ForeignKey("organization_roles.id"), nullable=False, index=True)
    ability_key = Column(String(60), nullable=False)


class OrganizationAbilityOverride(Base):
    """One organization differs from its type: granted=True adds or retunes an ability, False removes it."""
    __tablename__ = "organization_ability_overrides"
    __table_args__ = (UniqueConstraint("organization_id", "ability_key", name="uq_org_ability_override"),)

    id = Column(Integer, primary_key=True, index=True)
    organization_id = Column(Integer, ForeignKey("organizations.id"), nullable=False, index=True)
    ability_key = Column(String(60), nullable=False)
    granted = Column(Boolean, nullable=False)
    params_json = Column(Text, nullable=False, default="{}")


class AbilityAuditLog(Base):
    __tablename__ = "ability_audit_log"

    id = Column(Integer, primary_key=True, index=True)
    actor_id = Column(Integer, nullable=True)
    action = Column(String(60), nullable=False)
    subject = Column(String(200), nullable=False)
    old_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
