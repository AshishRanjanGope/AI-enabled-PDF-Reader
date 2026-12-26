import uuid

from sqlalchemy import Column, ForeignKey, Integer, JSON, String

from app.database.session import Base


class Account(Base):
    __tablename__ = "accounts"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String(254), nullable=False, unique=True)
    password_hash = Column(String(200), nullable=False)
    library = Column(JSON, nullable=False, default=dict)


class LoginSession(Base):
    __tablename__ = "login_sessions"

    digest = Column(String(64), primary_key=True)
    account_id = Column(String(36), ForeignKey("accounts.id"), nullable=False)
    expires = Column(Integer, nullable=False, index=True)
