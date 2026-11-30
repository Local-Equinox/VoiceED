"""Referral workflow statuses, reorganized report categories and category answers.

VoiceED screens reports and forwards them to the appropriate receiving office; the
old investigation-style statuses (under review, in progress, resolved) are replaced
with referral stages. Existing rows are mapped to the closest new value.

Revision ID: f1a7c3e9b2d4
Revises: eb8031649cd5
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "f1a7c3e9b2d4"
down_revision = "eb8031649cd5"
branch_labels = None
depends_on = None

NEW_STATUSES = (
    "RECEIVED",
    "INITIAL_SCREENING",
    "REFERRED",
    "ACKNOWLEDGED",
    "FURTHER_COORDINATION",
    "REFERRAL_COMPLETED",
    "CLOSED_NOT_REFERRED",
)
OLD_STATUSES = (
    "SUBMITTED",
    "UNDER_REVIEW",
    "ASSIGNED",
    "IN_PROGRESS",
    "AWAITING_ADDITIONAL_INFO",
    "RESOLVED",
    "CLOSED",
)
NEW_CATEGORIES = (
    "FACILITIES",
    "ACADEMIC",
    "STUDENT_SERVICES",
    "BULLYING_HARASSMENT",
    "SAFETY_SECURITY",
    "WELLBEING",
    "OTHER",
)
OLD_CATEGORIES = (
    "ACADEMIC",
    "HARASSMENT",
    "SAFETY",
    "DISCRIMINATION",
    "MENTAL_HEALTH",
    "VIOLENCE",
    "OTHER",
)

# CLOSED splits by history: reports that were resolved first completed their
# referral; anything else (rejections) was closed without referral.
REPORT_STATUS_UP = """CASE status::text
    WHEN 'SUBMITTED' THEN 'RECEIVED'
    WHEN 'UNDER_REVIEW' THEN 'INITIAL_SCREENING'
    WHEN 'ASSIGNED' THEN 'INITIAL_SCREENING'
    WHEN 'IN_PROGRESS' THEN 'REFERRED'
    WHEN 'AWAITING_ADDITIONAL_INFO' THEN 'FURTHER_COORDINATION'
    WHEN 'RESOLVED' THEN 'REFERRAL_COMPLETED'
    WHEN 'CLOSED' THEN CASE WHEN resolved_at IS NOT NULL
        THEN 'REFERRAL_COMPLETED' ELSE 'CLOSED_NOT_REFERRED' END
END::reportstatus_new"""

TIMELINE_STATUS_UP = """CASE status::text
    WHEN 'SUBMITTED' THEN 'RECEIVED'
    WHEN 'UNDER_REVIEW' THEN 'INITIAL_SCREENING'
    WHEN 'ASSIGNED' THEN 'INITIAL_SCREENING'
    WHEN 'IN_PROGRESS' THEN 'REFERRED'
    WHEN 'AWAITING_ADDITIONAL_INFO' THEN 'FURTHER_COORDINATION'
    WHEN 'RESOLVED' THEN 'REFERRAL_COMPLETED'
    WHEN 'CLOSED' THEN CASE WHEN remarks LIKE 'Rejected:%'
        THEN 'CLOSED_NOT_REFERRED' ELSE 'REFERRAL_COMPLETED' END
END::reportstatus_new"""

CATEGORY_UP = """CASE category::text
    WHEN 'ACADEMIC' THEN 'ACADEMIC'
    WHEN 'HARASSMENT' THEN 'BULLYING_HARASSMENT'
    WHEN 'DISCRIMINATION' THEN 'BULLYING_HARASSMENT'
    WHEN 'SAFETY' THEN 'SAFETY_SECURITY'
    WHEN 'VIOLENCE' THEN 'SAFETY_SECURITY'
    WHEN 'MENTAL_HEALTH' THEN 'WELLBEING'
    WHEN 'OTHER' THEN 'OTHER'
END::reportcategory_new"""

# Downgrade is lossy: several new values collapse into one old value.
STATUS_DOWN = """CASE status::text
    WHEN 'RECEIVED' THEN 'SUBMITTED'
    WHEN 'INITIAL_SCREENING' THEN 'UNDER_REVIEW'
    WHEN 'REFERRED' THEN 'IN_PROGRESS'
    WHEN 'ACKNOWLEDGED' THEN 'IN_PROGRESS'
    WHEN 'FURTHER_COORDINATION' THEN 'AWAITING_ADDITIONAL_INFO'
    WHEN 'REFERRAL_COMPLETED' THEN 'RESOLVED'
    WHEN 'CLOSED_NOT_REFERRED' THEN 'CLOSED'
END::reportstatus_new"""

CATEGORY_DOWN = """CASE category::text
    WHEN 'FACILITIES' THEN 'SAFETY'
    WHEN 'ACADEMIC' THEN 'ACADEMIC'
    WHEN 'STUDENT_SERVICES' THEN 'OTHER'
    WHEN 'BULLYING_HARASSMENT' THEN 'HARASSMENT'
    WHEN 'SAFETY_SECURITY' THEN 'SAFETY'
    WHEN 'WELLBEING' THEN 'MENTAL_HEALTH'
    WHEN 'OTHER' THEN 'OTHER'
END::reportcategory_new"""


def _swap(statuses, categories, report_status, timeline_status, category):
    postgresql.ENUM(*statuses, name="reportstatus_new").create(op.get_bind())
    postgresql.ENUM(*categories, name="reportcategory_new").create(op.get_bind())
    op.execute(
        f"ALTER TABLE reports ALTER COLUMN status TYPE reportstatus_new USING {report_status}"
    )
    op.execute(
        "ALTER TABLE report_timeline ALTER COLUMN status TYPE reportstatus_new "
        f"USING {timeline_status}"
    )
    op.execute(
        f"ALTER TABLE reports ALTER COLUMN category TYPE reportcategory_new USING {category}"
    )
    op.execute("DROP TYPE reportstatus")
    op.execute("DROP TYPE reportcategory")
    op.execute("ALTER TYPE reportstatus_new RENAME TO reportstatus")
    op.execute("ALTER TYPE reportcategory_new RENAME TO reportcategory")


def upgrade():
    _swap(
        NEW_STATUSES, NEW_CATEGORIES, REPORT_STATUS_UP, TIMELINE_STATUS_UP, CATEGORY_UP
    )
    op.add_column(
        "reports",
        sa.Column(
            "category_details", postgresql.JSONB(none_as_null=True), nullable=True
        ),
    )


def downgrade():
    op.drop_column("reports", "category_details")
    _swap(OLD_STATUSES, OLD_CATEGORIES, STATUS_DOWN, STATUS_DOWN, CATEGORY_DOWN)
