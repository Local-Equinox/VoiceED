"""Create (or reset) a demo account for local testing and demos.

Usage, from the backend directory with a configured .env:

    python scripts/create_demo_account.py                  # student account
    python scripts/create_demo_account.py --role admin     # administrator account

Log in on the website with school ID "demo" (or the email below) and the password.
Running it again resets the password and profile, so it is safe to repeat.

The credentials are public by design: do not run this against production unless you
accept that anyone who knows them can sign in.
"""

import argparse
import asyncio
import os
import sys
import uuid
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import select, or_  # noqa: E402

from app.database import async_session_maker  # noqa: E402
from app.models import Profile, UserRole  # noqa: E402
from app.services import supabase_service  # noqa: E402

DEFAULTS = {
    "email": "demo@example.com",
    "password": "demo1234",
    "school_id": "demo",
    "username": "demo",
    "full_name": "Demo Student",
}
ROLES = {"student": UserRole.STUDENT, "admin": UserRole.ADMIN, "super_admin": UserRole.SUPER_ADMIN}


def find_auth_user(admin, email):
    page = 1
    while True:
        users = admin.list_users(page=page, per_page=200)
        for user in users:
            if (user.email or "").lower() == email.lower():
                return user
        if len(users) < 200:
            return None
        page += 1


def ensure_auth_user(email, password, metadata):
    client = supabase_service.client
    if client is None:
        sys.exit("Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.")
    admin = client.auth.admin
    existing = find_auth_user(admin, email)
    attributes = {"password": password, "email_confirm": True, "user_metadata": metadata}
    if existing:
        admin.update_user_by_id(existing.id, attributes)
        return existing.id, False
    created = admin.create_user({"email": email, **attributes})
    return created.user.id, True


async def ensure_profile(user_id, args, role):
    async with async_session_maker() as db:
        # The demo's school ID and username must not belong to someone else.
        clash = await db.scalar(
            select(Profile).where(
                Profile.id != user_id,
                or_(Profile.school_id == args.school_id, Profile.username == args.username),
            )
        )
        if clash:
            sys.exit(
                f"School ID '{args.school_id}' or username '{args.username}' is already used by "
                f"{clash.email}. Pick others with --school-id / --username."
            )
        profile = await db.get(Profile, user_id)
        if profile is None:
            profile = Profile(id=user_id, email=args.email)
            db.add(profile)
        profile.email = args.email
        profile.username = args.username
        profile.full_name = args.full_name
        profile.school_id = args.school_id
        profile.birthday = profile.birthday or datetime(2005, 1, 1)
        profile.role = role
        profile.is_active = True
        profile.theme = profile.theme or "blue"
        await db.commit()


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--role", choices=ROLES, default="student")
    for key, value in DEFAULTS.items():
        parser.add_argument(f"--{key.replace('_', '-')}", default=value)
    args = parser.parse_args()
    if len(args.password) < 8:
        sys.exit("Use a password of at least 8 characters.")

    metadata = {"username": args.username, "full_name": args.full_name}
    user_id, created = ensure_auth_user(args.email, args.password, metadata)
    asyncio.run(ensure_profile(uuid.UUID(str(user_id)), args, ROLES[args.role]))
    print(
        f"{'Created' if created else 'Reset'} demo {args.role} account.\n"
        f"  Log in with:  {args.school_id}  (or {args.email})\n"
        f"  Password:     {args.password}"
    )


if __name__ == "__main__":
    main()
