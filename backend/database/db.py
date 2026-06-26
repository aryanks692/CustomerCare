import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# Use PostgreSQL if DATABASE_URL is set in the environment, otherwise fall back to SQLite.
# To use PostgreSQL, set DATABASE_URL in your .env:
#   DATABASE_URL=postgresql://user:password@localhost:5432/customer_care
_DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

if _DATABASE_URL and _DATABASE_URL.startswith("postgresql"):
    # PostgreSQL — no extra connect_args needed
    SQLALCHEMY_DATABASE_URL = _DATABASE_URL
    engine = create_engine(SQLALCHEMY_DATABASE_URL)
    print(f"[DB] Connected to PostgreSQL: {SQLALCHEMY_DATABASE_URL.split('@')[-1]}")
else:
    # SQLite fallback for local development
    SQLALCHEMY_DATABASE_URL = "sqlite:///./customer_care.db"
    engine = create_engine(
        SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False}
    )
    print("[DB] Using SQLite (local dev). Set DATABASE_URL in .env to use PostgreSQL.")

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
