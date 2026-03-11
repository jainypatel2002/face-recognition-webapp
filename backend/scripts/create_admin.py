from __future__ import annotations

import argparse

from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.enums import UserRole
from app.models.user import User


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", required=True)
    parser.add_argument("--role", choices=[UserRole.ADMIN.value, UserRole.OPERATOR.value], default=UserRole.ADMIN.value)
    args = parser.parse_args()

    with SessionLocal() as db:
        existing = db.scalar(select(User).where(User.email == args.email.lower().strip()))
        if existing:
            existing.password_hash = hash_password(args.password)
            existing.role = UserRole(args.role)
            db.add(existing)
            db.commit()
            print(f"Updated {existing.email}")
            return

        user = User(
            email=args.email.lower().strip(),
            password_hash=hash_password(args.password),
            role=UserRole(args.role),
        )
        db.add(user)
        db.commit()
        print(f"Created {user.email}")


if __name__ == "__main__":
    main()

