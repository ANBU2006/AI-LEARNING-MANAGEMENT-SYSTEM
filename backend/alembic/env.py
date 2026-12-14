from logging.config import fileConfig
from pathlib import Path
import sys
from urllib.parse import quote_plus

from alembic import context
from sqlalchemy import create_engine, pool, text

# Ensure backend root is on sys.path so `app.*` imports always resolve
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings
from app.models import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _ensure_mysql_database_exists() -> None:
    """Create the target MySQL database if it does not already exist."""
    if settings.DATABASE_URL:
        return
    user = quote_plus(settings.DB_USER)
    password = quote_plus(settings.DB_PASSWORD)
    server_url = (
        f"mysql+pymysql://{user}:{password}"
        f"@{settings.DB_HOST}:{settings.DB_PORT}/?charset=utf8mb4"
    )
    temp_engine = create_engine(server_url, poolclass=pool.NullPool)
    try:
        with temp_engine.connect() as conn:
            conn.execute(
                text(
                    f"CREATE DATABASE IF NOT EXISTS `{settings.DB_NAME}` "
                    "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
                )
            )
            conn.commit()
    finally:
        temp_engine.dispose()


def run_migrations_offline() -> None:
    context.configure(
        url=settings.sqlalchemy_database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    _ensure_mysql_database_exists()
    connectable = create_engine(
        settings.sqlalchemy_database_url,
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
