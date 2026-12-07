"""Add ReportED categories and referral status values.

Revision ID: f2719c4e0b6d
Revises: d6c7f84a125e
"""

from alembic import op

revision = "f2719c4e0b6d"
down_revision = "d6c7f84a125e"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("ALTER TYPE reportcategory ADD VALUE IF NOT EXISTS 'FACILITIES'")
    op.execute("ALTER TYPE reportcategory ADD VALUE IF NOT EXISTS 'STUDENT_SERVICES'")
    op.execute("ALTER TYPE reportstatus ADD VALUE IF NOT EXISTS 'REFERRED'")
    op.execute("ALTER TYPE reportstatus ADD VALUE IF NOT EXISTS 'REFERRAL_ACKNOWLEDGED'")
    op.execute("ALTER TYPE reportstatus ADD VALUE IF NOT EXISTS 'REFERRAL_COMPLETED'")


def downgrade():
    # Removing enum labels would require rewriting both reports and their timelines.
    raise RuntimeError("ReportED referral values are preserved to avoid losing report history")
