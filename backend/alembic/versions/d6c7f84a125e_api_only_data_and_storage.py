"""Keep VoiceED tables and private buckets behind the authorized API."""

from alembic import op
import sqlalchemy as sa

from app.settings import settings

revision = "d6c7f84a125e"
down_revision = "eb8031649cd5"
branch_labels = None
depends_on = None

# Report tables already have restrictive policies from e52f7d903ab1.
TABLES = (
    "profiles", "shared_materials", "inspire_stories", "inspire_quotes",
    "inspire_attachments", "inspire_reactions", "inspire_comments", "inspire_shares",
    "wellness_tips", "journal_entries", "mood_records", "wellness_goals",
    "wellness_goal_progress", "contact_messages", "user_activity", "api_sessions",
    "tracking_rate_limits", "account_actions", "moderation_actions",
    "verification_actions",
)


def upgrade():
    for table in TABLES:
        op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")
        op.execute(
            f"CREATE POLICY voiceed_backend_only ON public.{table} AS RESTRICTIVE "
            "FOR ALL TO anon, authenticated USING (false) WITH CHECK (false)"
        )

    buckets = {
        settings.REPORT_STORAGE_BUCKET,
        settings.INSPIRE_STORAGE_BUCKET,
        settings.SUPABASE_STORAGE_BUCKET,
    }
    names = ", ".join(
        str(sa.literal(name).compile(compile_kwargs={"literal_binds": True}))
        for name in sorted(buckets)
    )
    op.execute(f"UPDATE storage.buckets SET public = false WHERE id IN ({names})")
    op.execute(
        "CREATE POLICY voiceed_backend_only ON storage.objects AS RESTRICTIVE "
        f"FOR ALL TO anon, authenticated USING (bucket_id NOT IN ({names})) "
        f"WITH CHECK (bucket_id NOT IN ({names}))"
    )


def downgrade():
    op.execute("DROP POLICY voiceed_backend_only ON storage.objects")
    for table in TABLES:
        op.execute(f"DROP POLICY voiceed_backend_only ON public.{table}")
