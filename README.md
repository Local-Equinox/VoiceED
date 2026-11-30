# VoiceED

A student voice and wellbeing platform with a Next.js frontend (`frontend/`) and a FastAPI + Supabase backend (`backend/`).

- Setup and deployment: [DEPLOYMENT_SETUP.md](DEPLOYMENT_SETUP.md)
- Folder layout: [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md)

This README lists what this fork changed compared with the upstream repository, so contributors can see what is different before they pull or review.

---

## Changes in this fork

### 1. ReportED rework

ReportED is now a referral service. Reports are passed to the right school office; VoiceED does not investigate them.

**Submission flow** ([ReportSubmission.jsx](frontend/components/features/report/ReportSubmission.jsx)) is a 5-step wizard:

1. **Type of Concern.** The reporter picks a category first.
2. **Your Information.** Anonymous reports collect nothing. Identified reports collect a name and at least one contact (email or another contact method).
3. **Report Details.** Each category asks its own questions. Location is required only for Facilities.
4. **Review & Privacy.** The reporter sees a privacy notice and a scope disclaimer, and must tick an acknowledgment before submitting.
5. **Reference Number.** A receipt shows the reference number, with Copy and Check Status buttons.

**Categories** are:
- Facilities
- Academic
- Student Services
- Bullying & Harassment
- Safety & Security
- Wellbeing & Mental Health
- Other

Category questions are defined twice, and both copies must stay in sync:
- Frontend: [lib/reportCategories.js](frontend/lib/reportCategories.js)
- Backend (validates submissions): [app/services/report_categories.py](backend/app/services/report_categories.py)

The backend rejects unknown question keys and invalid options. Answers are stored in a new `category_details` JSONB column.

**Statuses** replace the old ones:

| Status | Meaning |
|---|---|
| `received` | Submitted, not yet reviewed (default) |
| `initial_screening` | Assigned to an admin, being reviewed |
| `referred` | Passed to the responsible office |
| `acknowledged` | The office confirmed receipt |
| `further_coordination` | More information needed from the reporter (only allowed when the reporter left contact details) |
| `referral_completed` | Final: the referral was handled |
| `closed_not_referred` | Final: closed without referral (for example, out of scope or a duplicate) |

Allowed transitions are in `TRANSITIONS` in [app/services/\_\_init\_\_.py](backend/app/services/__init__.py), mirrored by `STATUS_TRANSITIONS` in the frontend. Assigning a report moves it from `received` to `initial_screening`, and rejecting it sets `closed_not_referred`.

**Tracking**:
- `/track` is a new lookup page with a status guide.
- `/track/[code]` shows the status and status history only, never the report contents. This is the same for everyone, including logged-in owners.
- The API endpoint is `GET /api/v1/reports/track/{code}` and returns `ReportStatusResponse`.
- The old private access-token link was removed. Confirmation emails now link to `/track/{code}`.

**ReportED page** ([app/report-ed/page.jsx](frontend/app/report-ed/page.jsx)):
- A red "not for emergencies" notice at the top, with links to 911, the NCMH crisis line 1553 and the Immediate Help section. Step 1 of the wizard repeats it.
- A new "What happens after I submit?" section with a "not an investigative body" disclaimer and a link to `/track`.

**Admin and dashboard**:
- The report card, timeline, detail and workload views and the admin and "My Reports" pages use the shared status and category definitions.
- Admin stats now return `status_counts` (a count per status) instead of fixed fields.
- The admin detail view shows category answers, and hides "Further coordination" when the reporter left no contact.

**Removed**: `ReportForm.jsx`, `ReportMethodSelector.jsx`, `TrackingCodeDisplay.jsx` and the old tracking page stylesheet (`tracking.module.css`, replaced by `app/track/track.module.css`).

> ⚠️ **To do:** [PrivacyNotice.jsx](frontend/components/features/report/PrivacyNotice.jsx) contains highlighted `[TO CONFIRM]` placeholders: the list of receiving offices, when contact details are shared with an office, the data retention period, and the data privacy contact. Fill these in with the school before launch.

### 2. Database migration

New Alembic revision `f1a7c3e9b2d4_referral_workflow` (revises `eb8031649cd5`) does the following:
- Replaces the `reportstatus` and `reportcategory` enum types and maps existing rows to the new values.
  - Old `closed` reports become `referral_completed` if they were resolved, and `closed_not_referred` otherwise.
- Adds the `reports.category_details` JSONB column.
- **The downgrade loses information**, because the new statuses collapse back into the old ones.

[alembic/env.py](backend/alembic/env.py) now escapes `%` in `DATABASE_URL`. Without this, migrations crash when the database password contains URL-encoded characters such as `%3F`.

Run with `alembic upgrade head`. The current head is `f1a7c3e9b2d4`.

### 3. Theme and appearance

- **New background.** A night desk and city scene replaces the old backgrounds. There is one version per theme color: `public/bg.jpg` (blue) and `public/bg-{purple,red,green,orange,pink}.jpg`. The old `bg*.png` files were removed.
- **The theme only applies on Save.** In Settings, picking a color no longer changes the theme straight away; it changes when you click **Save Settings**. Closing without saving keeps the current theme.
- **Settings close button.** The bare "X" is now a proper boxed close button (`.modal-close-btn`).
- **Themed favicon and logo.** The browser-tab icon and the navbar logo now follow the selected theme.
  - Icons are in `public/favicons/favicon-{theme}.png` and `public/favicons/apple-icon.png`.
  - The logic is in [hooks/useActiveTheme.js](frontend/hooks/useActiveTheme.js) and [components/shared/ThemeFavicon.jsx](frontend/components/shared/ThemeFavicon.jsx).

### 4. Loading overlay

- The full-screen loading overlay no longer appears when you move between pages. `app/loading.jsx` was deleted, and the dashboard no longer blocks on first load.
- The overlay still appears while something is being saved or uploaded (ShareED uploads, InspireED actions, wellness activity saves).

### 5. Footer

John Erwin's and Joshua Louise's bios now include "Co-Developer".

### 6. Supabase and local setup

- [frontend/lib/supabaseClient.ts](frontend/lib/supabaseClient.ts) accepts the newer publishable key (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), and still falls back to `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Storage buckets used: `voiceed-reports`, `voiceed-inspire`, `voiceed-uploads`. All three are private with a 25 MB limit.
- Environment files are git-ignored and must be created locally: `frontend/.env.local` and `backend/.env`. See [DEPLOYMENT_SETUP.md](DEPLOYMENT_SETUP.md) for the variables. Never commit keys.

### 7. Demo account

[backend/scripts/create_demo_account.py](backend/scripts/create_demo_account.py) creates a ready-to-use login. It is safe to run more than once.

```bash
cd backend
python scripts/create_demo_account.py                 # student: demo / demo1234
python scripts/create_demo_account.py --role admin    # same account, admin role
```

It needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` in `backend/.env`. Use it for development and demos only, never on production.

---

## Known issues

- **Python 3.13:** the pinned `SQLAlchemy==2.0.25` and `asyncpg==0.29` do not work on Python 3.13. Use Python 3.11 or 3.12, or update both pins.
- **Email:** confirmation and status emails need SMTP settings. Without them, sending fails (the report itself is still saved).
- **Hosting without IPv6** (for example Railway): use Supabase's **Session pooler** connection string, not the direct `db.<project>.supabase.co` host.
