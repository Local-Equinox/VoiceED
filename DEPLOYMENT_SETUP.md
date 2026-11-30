# VoiceED production deployment

```mermaid
flowchart LR
    Hostinger["Hostinger DNS"] -. "apex + API records" .-> Web
    Hostinger -.-> API
    Hostinger -. "sender DNS records" .-> Resend["Resend transactional delivery"]
    User["User's browser"] --> Web["Railway frontend · example.com"]
    Web -->|"HTTPS API requests"| API["Railway backend · api.example.com"]
    Web <-->|"sign-in and callback"| Auth["Supabase Auth"]
    Auth <-->|"OAuth 2.0"| Google["Google"]
    API -->|"identity validation"| Auth
    API --> Data["Supabase Postgres + Storage"]
    API -->|"report receipts and updates"| Resend
    Auth -->|"confirmation, invitation and reset email"| Resend
```

Replace `example.com` with your Hostinger domain and `<project-ref>` with your Supabase project reference. The frontend uses the apex, the API uses `api.example.com`, and Resend sends from `notify.example.com`. Hostinger continues to handle your existing inboxes.

## 1. Recommended setup order

1. Create the production Supabase project and collect its connection details and API keys. Confirm which database and storage buckets the deployment should use.
2. Connect both Railway services to the repository and configure their build, start and health check settings. Reserve the custom domains.
3. Publish the Railway records in Hostinger. Add the Resend records in the same DNS zone and verify the sending domain.
4. Configure Supabase Auth URLs, Google OAuth and custom SMTP. Populate both Railway services' variables.
5. Deploy the backend with its migration step, then deploy the frontend with the final public API URL. Run the verification checklist before directing users to production.

## 2. Railway services

1. Create a Railway project from the GitHub repository. Add a second service using **New → GitHub Repo**, select the same repository, and confirm both services use the intended production branch under **Settings → Source**.
2. Set the root directory for each service and use the Railpack builder. Enter these commands in the build and deploy settings. [Railway monorepos](https://docs.railway.com/deployments/monorepo) · [Railway build settings](https://docs.railway.com/builds/build-configuration)

   | Setting | Frontend | Backend |
   | --- | --- | --- |
   | Root directory | `/frontend` | `/backend` |
   | Dependency installation | Railpack uses the npm lockfile. Use `npm ci` for a local clean install. | Railpack installs `requirements.txt` with pip. |
   | Build command | `npm run build` | Leave the custom build command blank. |
   | Start command | `npm start -- --hostname 0.0.0.0 --port "$PORT"` | `uvicorn app.main:app --host 0.0.0.0 --port "$PORT"` |
   | Pre-deploy command | Leave blank. | `alembic upgrade head` |
   | Healthcheck Path | `/` | `/health` |

3. In each service's **Variables** tab, add the values from section 6. Railway provides `PORT`. Set frontend `NEXT_PUBLIC_*` variables before building and rebuild after any changes. The backend allows credentials from the exact frontend origin in `BACKEND_CORS_ORIGINS`. Keep both endpoints on HTTPS under the same registrable domain for the refresh cookie.
4. **Confirm before deploying.** Verify that `DATABASE_URL` points to the intended Supabase project and back up any existing data. The current Alembic head is `f1a7c3e9b2d4`. The pre-deploy step applies pending migrations before the API starts. In **Supabase → Storage**, provision the configured buckets as needed. Keep report evidence private and allow PNG, JPEG and PDF uploads up to 25 MiB per file. Confirm the Inspire bucket is private. [Railway pre-deploy commands](https://docs.railway.com/deployments/pre-deploy-command)
5. In each service, open **Settings → Networking → Public Networking**. Use **Generate Domain** if you need a temporary endpoint for health checks. Add the production domains as described below. Confirm the routing port matches the service's listening port and that both health checks return HTTP 200. The backend health endpoint checks HTTP startup. Use a signed-in API request to verify database and Auth access. [Railway networking](https://docs.railway.com/networking/public-networking) · [Railway health checks](https://docs.railway.com/deployments/healthchecks)

## 3. Hostinger DNS and HTTPS

1. In Railway **Public Networking → + Custom Domain**, add `example.com` to the frontend and `api.example.com` to the backend. Open each domain's DNS instructions and copy its routing target and verification TXT record. [Railway custom domains](https://docs.railway.com/networking/domains/working-with-domains)
2. In Hostinger hPanel, open **Domains → DNS → select domain → DNS records**. **Confirm** the domain uses Hostinger nameservers before editing this zone. Use the zone's relative record name when hPanel appends your domain. [Hostinger DNS records](https://www.hostinger.com/support/1583249-how-to-manage-dns-records-at-hostinger/)

   | Purpose | Type | Hostinger name | Value |
   | --- | --- | --- | --- |
   | Frontend routing | ALIAS (shown as CNAME ALIAS) | `@` | Frontend CNAME target from Railway |
   | Frontend ownership | TXT | Verification name from the frontend's Railway instructions | Verification value from the same Railway record |
   | API routing | CNAME | `api` | Backend CNAME target from Railway |
   | API ownership | TXT | Verification name from the backend's Railway instructions | Verification value from the same Railway record |

3. At the apex, choose CNAME in Hostinger and use `@` to create the flattened ALIAS. Replace conflicting website routing records for the same hostnames after confirming the cutover. Preserve Hostinger's existing mail records, including MX at `@`. [Hostinger apex ALIAS setup](https://www.hostinger.com/support/10067986-how-to-manage-alias-records-at-hostinger/)
4. Wait for Railway to verify both domains and provision HTTPS. The apex ALIAS resolves as address records. Check both routes with the following commands after replacing the sample domain. [Railway TLS troubleshooting](https://docs.railway.com/networking/troubleshooting/ssl)

   ```sh
   nslookup example.com
   nslookup -type=CNAME api.example.com
   curl -fsS -o /dev/null -w '%{http_code}\n' https://example.com/
   curl -fsS https://api.example.com/health
   ```

## 4. Resend and Hostinger Email

1. In **Resend → Domains → Add Domain**, add `notify.example.com`. Copy the sending records from Resend into the existing Hostinger DNS zone. These names assume Resend's default return path. Use the dashboard's names if yours differ. [Resend domain verification](https://resend.com/docs/dashboard/domains/introduction)

   | Purpose | Type | Typical Hostinger name | Value |
   | --- | --- | --- | --- |
   | DKIM signing | TXT | `resend._domainkey.notify` | DKIM value shown by Resend |
   | Return-path SPF | TXT | `send.notify` | SPF value shown by Resend |
   | Return-path routing | MX | `send.notify` | Mail server and priority shown by Resend |
   | DMARC policy, if applicable | TXT | `_dmarc.notify` | Policy confirmed with the domain owner, taking inherited policy into account |

2. Click **Verify DNS Records** in Resend. Once verified, use `no-reply@notify.example.com` as the From address. Under **API Keys**, create a sending key scoped to the verified domain. Store it in Railway backend Variables as `SMTP_PASSWORD`. Use a separate sending key for Supabase if you want to rotate them independently. [Resend SMTP](https://resend.com/docs/send-with-smtp)
3. **Confirm the Railway plan.** VoiceED's report receipt and status-update mailer uses SMTP with STARTTLS. Railway requires **Pro or higher** for outbound SMTP. Redeploy after upgrading to enable it. On Free, Trial or Hobby, backend report email requires a code change to use Resend's HTTPS API. Supabase's own SMTP connection is independent of the Railway plan. [Railway outbound networking](https://docs.railway.com/networking/outbound-networking)
4. In **Supabase → Authentication → SMTP Settings**, enable custom SMTP. Enter `smtp.resend.com`, port `587`, username `resend`, the Auth sending key as the password, and the same verified sender address and name. Keep Resend click tracking disabled for confirmation and recovery links. VoiceED sends report mail from Railway. Supabase sends account emails through the SMTP settings on its own project. [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
5. Submit a report with an address you control and request a password reset for a test account. Confirm receipt in your inbox and delivery in **Resend → Emails**. Open each link and check that it lands on the production frontend.

## 5. Supabase Auth and Google OAuth

1. In the Supabase project's **Connect** dialog and **Project Settings → API Keys**, get the project URL, legacy `anon` key and legacy `service_role` key used by this configuration. Use the same project across both services. In **Authentication → URL Configuration**, set the Site URL to `https://example.com`. Allow `https://example.com/auth/callback` and `https://example.com/reset-password`. Add other origins only when you intend to support them. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys) · [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
2. In **Supabase → Authentication → Sign In / Providers → Google**, copy the provider callback URL. In **Google Cloud Console → Google Auth Platform → Clients**, create a **Web application** OAuth client. Add `https://example.com` under authorized JavaScript origins and paste the **Supabase** callback under authorized redirect URIs. Enter the client ID and secret in Supabase's Google provider settings and enable it. **Confirm** the consent screen's audience and publishing status so intended users can sign in. [Supabase Google OAuth](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

   | Dashboard | URL | Purpose |
   | --- | --- | --- |
   | Google OAuth client → Authorized redirect URIs | `https://<project-ref>.supabase.co/auth/v1/callback` (copy from Supabase) | Google returns the OAuth result to Supabase. |
   | Supabase → Redirect URLs | `https://example.com/auth/callback` | Supabase returns the browser to VoiceED for sign-in or invitation completion. |
   | Supabase → Redirect URLs | `https://example.com/reset-password` | Supabase returns the browser to VoiceED for password recovery. |

3. Test email registration and password login, plus **Continue with Google**. Supabase manages account identities, password authentication, and its browser session. VoiceED's frontend uses PKCE and persists the Supabase browser session. It also establishes a separate application session for the API.

   ```text
   User → VoiceED frontend → Supabase starts OAuth → Google
        → Supabase /auth/v1/callback → VoiceED /auth/callback
        → Supabase browser session → VoiceED API session
   ```

4. The frontend callback sends the Supabase access token to `POST /api/v1/auth/callback`. The backend validates that token through Supabase Auth and issues a VoiceED access JWT plus an HTTP-only refresh cookie for an eligible profile. Protected API routes validate the **VoiceED** JWT with `SECRET_KEY`, check the active API session and profile, and enforce role restrictions. The app refreshes its API session through `/api/v1/auth/refresh`.

## 6. Environment variables

Set these in the corresponding Railway service's **Variables** tab. Use actual values in the dashboard and keep local environment files and repository examples free of production secrets.

### Frontend

| Variable | Service | Purpose | Where to obtain it |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Railway frontend | Public API base URL | `https://api.example.com/api/v1` |
| `NEXT_PUBLIC_SUPABASE_URL` | Railway frontend | Public Auth project URL | Supabase **Connect** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Railway frontend | Public browser key | Supabase **Project Settings → API Keys → Legacy anon key** |
| `RAILPACK_NODE_VERSION` | Railway frontend | Build/runtime version | Use `22`, which meets the Next.js lockfile minimum of 20.9. |

### Backend

| Variable | Service | Purpose | Where to obtain it |
| --- | --- | --- | --- |
| `DATABASE_URL` | Railway backend | **Secret** Postgres connection for the API and Alembic | Supabase **Connect → Session pooler**. Use `postgresql+asyncpg://`, the pooler credentials and port `5432`. Use `?ssl=require`. |
| `SECRET_KEY` | Railway backend | **Secret** stable signing and tracking key | Generate a random value with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Keep it stable across deployments. |
| `SUPABASE_URL` | Railway backend | Auth and Storage project URL | Same Supabase project as the frontend |
| `SUPABASE_ANON_KEY` | Railway backend | Public Supabase key used for password reset | Same legacy anon key as the frontend |
| `SUPABASE_SERVICE_ROLE_KEY` | Railway backend | **Secret** privileged Auth and Storage access | Supabase **Project Settings → API Keys → Legacy service_role key** |
| `FRONTEND_URL` | Railway backend | Public frontend base for links and redirects | `https://example.com` |
| `BACKEND_CORS_ORIGINS` | Railway backend | Allowed browser origins | JSON array `["https://example.com"]`, without a trailing slash in the origin |
| `DEBUG` / `API_V1_PREFIX` | Railway backend | Production debug and route configuration | `false` / `/api/v1` |
| `REFRESH_COOKIE_SECURE` / `REFRESH_COOKIE_SAMESITE` | Railway backend | HTTPS-only refresh cookie with same-site default | `true` / `lax` |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` | Railway backend | Resend SMTP connection | `smtp.resend.com` / `587` / `resend` |
| `SMTP_PASSWORD` | Railway backend | **Secret** SMTP credential | Resend sending API key |
| `EMAILS_FROM_EMAIL` / `EMAILS_FROM_NAME` | Railway backend | Report sender address and display name | `no-reply@notify.example.com` / `VoiceED` |
| `SUPABASE_STORAGE_BUCKET` / `REPORT_STORAGE_BUCKET` / `INSPIRE_STORAGE_BUCKET` | Railway backend | Storage bucket names | Supabase **Storage**. Defaults are `voiceed-uploads`, `voiceed-reports` and `voiceed-inspire`. Confirm they match the project. |
| `RAILPACK_PYTHON_VERSION` | Railway backend | Build/runtime version | Use `3.11`, compatible with the backend's declared Python range and asyncpg pin. |

Use the session pooler URI rather than copying the localhost example. If the database password contains URL-reserved characters, use a URL-encoded URI. Alembic's INI interpolation also requires escaping percent signs when passing the URL into its configuration. The current migration script forwards the URL directly, so use a strong URL-safe database password for this setup if needed. `SUPABASE_JWT_SECRET` is declared in settings but unused in the current Auth flow. Store the Google client secret and the Auth SMTP key in Supabase. [Supabase database connections](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Railpack Python](https://railpack.com/languages/python/) · [Railpack Node.js](https://railpack.com/languages/node)

## 7. Verification checklist

- [ ] Hostinger DNS resolves the apex and API subdomain, and Railway shows both custom domains verified.
- [ ] `https://example.com/` and `https://api.example.com/health` return HTTP 200 with valid TLS.
- [ ] Browser requests reach the production API. The API returns the expected CORS origin and permits credentials.
- [ ] Railway pre-deploy migrations succeeded and a signed-in request to `/api/v1/users/me` returns the current profile.
- [ ] A request to the protected profile endpoint without credentials returns HTTP 401. Check with `curl -i https://api.example.com/api/v1/users/me`.
- [ ] Email registration, password sign-in and Google sign-in work. OAuth returns to the production callback.
- [ ] Refreshing the browser preserves sign-in. After access-token expiry, the refresh endpoint renews the API session.
- [ ] Resend shows the sending domain as verified. Report receipts and Supabase Auth emails arrive and their links work.
- [ ] The production variables match the correct services and Supabase project. All secrets are scoped to the backend or Supabase dashboard.

## 8. Troubleshooting

| Symptom | Check first |
| --- | --- |
| DNS resolves but Railway returns 404 or HTTPS is pending | Compare both Railway verification TXT records and routing targets with the authoritative Hostinger zone. Check for conflicting website records and confirm Railway's target port. |
| Browser reports CORS or calls localhost | Compare the browser's exact origin with `BACKEND_CORS_ORIGINS`. Rebuild the frontend after updating `NEXT_PUBLIC_API_URL`. |
| Google reports `redirect_uri_mismatch` or the browser returns to localhost | Check Google's authorized **Supabase** callback and Supabase's production Site URL and **frontend** redirect allowlist. |
| Resend remains unverified or a report email fails | Check for duplicated domain suffixes, mismatched DKIM/SPF values and MX priority. If verified, check Railway's plan, SMTP credentials, verified From address and Resend delivery events. |
| Auth email fails while report email works | Check custom SMTP inside Supabase and its Auth logs. Check the link destination and click tracking settings. |
| Sign-in works but API requests return 401 | Check that both services use the same Supabase project. Inspect the VoiceED JWT and refresh request in the browser, confirm HTTPS and the shared registrable domain, and verify the backend uses a consistent `SECRET_KEY`. |
