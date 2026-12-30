# Ahoum · Sessions Marketplace

A full-stack marketplace where people sign in with **Google or GitHub OAuth**, browse spiritual-wellbeing **sessions** (meditation, breathwork, sound healing, astrology…), and **book** them. **Creators** publish sessions and track bookings and revenue.

Built for the Ahoum SpiritualTech Full-Stack Developer Intern assignment.

> **Demo video:** [YouTube](https://youtu.be/yv0BfHh3e-8) · [Google Drive (backup)](https://drive.google.com/file/d/1jRUIvZByVqJDKvXuoRyQJbGvtPv7ddJT/view?usp=sharing) · **Live flow:** GitHub OAuth → session → Razorpay Checkout (test mode) → booking confirmed

## Demo video

Recorded end to end: browse the catalog → open a session → sign in with GitHub OAuth → book with Razorpay Checkout (test mode) → payment signature verified on the backend → booking confirmed in My Dashboard.

[![Watch the demo video](docs/demo-video.jpg)](https://youtu.be/yv0BfHh3e-8)

**[Watch on YouTube](https://youtu.be/yv0BfHh3e-8)** · [Backup on Google Drive](https://drive.google.com/file/d/1jRUIvZByVqJDKvXuoRyQJbGvtPv7ddJT/view?usp=sharing)

| Layer | Technology |
| --- | --- |
| Frontend | React 18 + Vite + Tailwind CSS + React Router (client-side SPA) |
| Backend | Django 5 + Django REST Framework + drf-spectacular (OpenAPI/Swagger) |
| Database | PostgreSQL 16 |
| Auth | Google (ID token) + GitHub (OAuth authorization-code flow) → **JWT** access/refresh issued by Django |
| Storage | MinIO (S3 compatible) via `django-storages` |
| Payments | **Razorpay Checkout** or **Stripe Checkout** (test mode), selectable via `PAYMENT_PROVIDER` |
| Infra | Docker Compose: `nginx` reverse proxy, `frontend`, `backend`, `db`, `minio` |

---

## Features

### Core
- **OAuth login** with Google and/or GitHub, **JWT** access + refresh tokens (rotation + blacklisting), transparent token refresh in the SPA.
- **Two roles**: `user` (browse & book) and `creator` (create & manage own sessions). Anyone can upgrade to creator from their dashboard; roles are **enforced on the backend** with DRF permission classes and **mirrored on the frontend** with route guards.
- **Public catalog** with search, category filters, online/in-person filter, sorting and pagination.
- **Session detail page** with a "Book Now" option that reflects every state (not signed in, sold out, already booked, past, host, pending payment).
- **Booking flow**: capacity checks under row locks (no overselling), no double bookings, creators can't book their own sessions.
- **User dashboard**: active and past/cancelled bookings, cancel booking, profile (name, bio, avatar upload).
- **Creator dashboard**: KPI cards (upcoming sessions, bookings, attendees, revenue), session management (create / edit / cancel), per-session attendee list and recent bookings table.

### Bonus
- **Payments (test mode)**, two providers, chosen by `PAYMENT_PROVIDER` (`razorpay` | `stripe` | `auto`):
  - **Razorpay Checkout** (default when keys are present): the backend creates an **Order**, the SPA opens Razorpay Checkout, and the backend confirms the booking only after verifying the **HMAC-SHA256 signature** (`order_id|payment_id`) — a tampered or foreign payment is rejected.
  - **Stripe Checkout**: bookings confirm via **signed webhook** (`checkout.session.completed`) or a fallback `confirm-payment` call on the success page, so it works even without a public webhook URL.
  - If the user closes the payment window, the pending booking is cancelled and the seat released.
- **MinIO / S3 uploads**: avatars and session covers are stored in a MinIO bucket and served through Nginx (`/minio-media/<bucket>/…`). 5 MB limit and image-type validation.
- **Rate limiting** on sensitive endpoints: OAuth login/callback, booking creation and file uploads — DRF throttles **plus** `django-ratelimit`, backed by a **shared database cache** so limits apply across all Gunicorn workers.

### Engineering quality
- **49 backend tests** (auth, roles, CRUD ownership, booking rules, capacity, scopes, payments, webhooks, rate-limit-friendly design).
- OpenAPI 3 schema + Swagger UI at `/api/docs/`.
- Consistent JSON error shape `{"detail": "...", "errors": {field: [...]}}`; HTTP 429 for throttling.
- Health endpoint `/api/health/`, container healthchecks, log rotation, idempotent seeding.
- GitHub Actions CI: backend tests against Postgres + frontend production build.

---

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>React SPA"]
    subgraph Docker["Docker Compose network"]
        Nginx["nginx :80<br/>reverse proxy"]
        FE["frontend<br/>nginx + static SPA"]
        BE["backend<br/>Gunicorn + Django/DRF"]
        DB[("db<br/>PostgreSQL 16")]
        MINIO[("minio<br/>S3 storage")]
    end
    Google["Google OAuth"]
    GitHub["GitHub OAuth"]
    Stripe["Stripe Checkout"]
    Razorpay["Razorpay Checkout"]

    Browser -->|"/ (pages, assets)"| Nginx
    Browser -->|"/api/* JSON + JWT"| Nginx
    Browser -->|"/minio-media/*"| Nginx
    Nginx --> FE
    Nginx --> BE
    Nginx --> MINIO
    BE --> DB
    BE -->|"avatars, covers"| MINIO
    Browser -->|"ID token"| Google
    Browser -->|"redirect"| GitHub
    GitHub -->|"code → /api/auth/github/callback"| Nginx
    Browser -->|"checkout"| Stripe
    Stripe -->|"webhook"| Nginx
    Browser -->|"order + checkout"| Razorpay
    Razorpay -.->|"payment_id + signature (verified by BE)"| Browser
```

**Request routing (single origin, so no CORS pain in the browser):**

| Path | Handled by |
| --- | --- |
| `/` and all SPA routes | `frontend` (static build, SPA fallback to `index.html`) |
| `/api/*` | `backend` (Django REST API, Swagger at `/api/docs/`) |
| `/admin/*`, `/static/*` | `backend` (Django admin, WhiteNoise static) |
| `/minio-media/<bucket>/*` | `minio` (public-read media bucket) |

**OAuth → JWT flow**

```mermaid
sequenceDiagram
    participant SPA
    participant Django
    participant Provider as Google / GitHub
    SPA->>Provider: Google Identity Services / GitHub authorize
    Provider-->>SPA: Google ID token (credential)
    Provider-->>Django: GitHub redirect with ?code&state
    Django->>Provider: Verify ID token / exchange code (server-side, state signed)
    Provider-->>Django: verified email, name
    Django-->>SPA: JWT access + refresh (Google: JSON, GitHub: redirect to /auth/callback)
    SPA->>Django: API calls with Authorization: Bearer <access>
    SPA->>Django: POST /api/auth/refresh/ on 401 (rotates + blacklists)
```

---

## Quick start

### Prerequisites
- Docker Engine 24+ with Docker Compose v2 (`docker compose version`)
- Nothing else — Python, Node and PostgreSQL all run inside containers.

### 1. Clone and configure

```bash
git clone <your-repo-url> ahoum-sessions-marketplace
cd ahoum-sessions-marketplace
cp .env.example .env
```

Open `.env` and at minimum set a real `DJANGO_SECRET_KEY`:

```bash
python -c "import secrets; print(secrets.token_urlsafe(50))"
```

OAuth and payment variables can stay empty for the first run (the UI hides buttons that aren't configured and shows a helpful notice); add `GITHUB_*`, `GOOGLE_CLIENT_ID` or `RAZORPAY_*` when you have them.

### 2. Start everything with one command

```bash
docker compose up --build
```

The `backend` container automatically waits for PostgreSQL, runs migrations, creates the cache table, collects static files, creates the media bucket in MinIO, creates the admin superuser and seeds demo data. First boot takes ~1 minute.

### 3. Open the app

| URL | What |
| --- | --- |
| http://localhost | Sessions marketplace (catalog) |
| http://localhost/api/docs/ | Swagger UI / OpenAPI |
| http://localhost/api/health/ | Health check |
| http://localhost/admin/ | Django admin (`DJANGO_SUPERUSER_EMAIL` / `DJANGO_SUPERUSER_PASSWORD`) |

### 4. Stop / reset

```bash
docker compose down          # stop
docker compose down -v       # stop and delete database + media volumes
docker compose logs -f backend
```

Optional: `make up`, `make down`, `make logs`, `make test`, `make reset` (see `Makefile`).

---

## Environment variables

Every variable lives in [`.env.example`](.env.example) with comments. Summary:

| Variable | Purpose | Default |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Django secret | change me |
| `DJANGO_DEBUG` | Debug mode | `1` |
| `DJANGO_ALLOWED_HOSTS` | Host header allow-list | `localhost,127.0.0.1,backend` |
| `DJANGO_SUPERUSER_EMAIL` / `_PASSWORD` | Auto-created admin | `admin@ahoum.dev` |
| `SEED_DEMO_DATA` | Seed demo content on boot | `1` |
| `POSTGRES_*` | Database connection | `ahoum / ahoum / ahoum` |
| `HTTP_PORT` | Host port for Nginx | `80` |
| `BACKEND_PUBLIC_URL` | Public backend URL (GitHub callback) | `http://localhost` |
| `FRONTEND_URL` | SPA URL (OAuth + Stripe redirects) | `http://localhost` |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | Allowed origins | `http://localhost` |
| `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` | Token lifetimes | `30`, `7` |
| `GOOGLE_CLIENT_ID` | Enables Google login | – |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Enables GitHub login | – |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` | Enables Stripe (test mode) | – |
| `STRIPE_WEBHOOK_SECRET` | Verifies Stripe webhooks | – |
| `STRIPE_CURRENCY` | Stripe checkout currency | `inr` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Enables Razorpay (test mode, `rzp_test_…`) | – |
| `PAYMENT_PROVIDER` | `razorpay`, `stripe` or `auto` | `auto` |
| `PAYMENT_CURRENCY` | Razorpay order currency | `inr` |
| `MINIO_ROOT_USER` / `_PASSWORD`, `MINIO_BUCKET` | Object storage | `minioadmin`, `ahoum-media` |
| `MEDIA_PUBLIC_URL` | Public media URL prefix | `http://localhost/minio-media/ahoum-media/` |
| `MAX_UPLOAD_MB` | Upload size limit | `5` |
| `THROTTLE_OAUTH`, `THROTTLE_BOOKING`, `THROTTLE_UPLOAD` | Rate limits | `10/min`, `20/min`, `20/min` |

After changing `.env`, restart: `docker compose up -d --force-recreate backend`.

---

## OAuth client setup

### Google (recommended, no client secret needed)

1. Open [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials). Create/select a project.
2. (First time only) On **OAuth consent screen**, choose *External*, fill in the app name and support email, and add yourself as a test user.
3. **Create credentials → OAuth client ID → Web application**.
4. **Authorized JavaScript origins**: `http://localhost` (add your production origin later).
   No redirect URI is needed: the frontend uses Google Identity Services, which returns an ID token that Django verifies server-side against your client ID.
5. Copy the client ID into `.env`:

   ```env
   GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
   ```

6. `docker compose up -d --force-recreate backend` → the "Continue with Google" button appears on `/login`.

> The API only trusts ID tokens whose `aud` matches `GOOGLE_CLIENT_ID` **and** whose `email_verified` is true.

### GitHub

1. Open [GitHub → Settings → Developer settings → OAuth Apps → New OAuth App](https://github.com/settings/developers).
2. Fill in:
   - **Application name**: Ahoum Sessions (local)
   - **Homepage URL**: `http://localhost`
   - **Authorization callback URL**: `http://localhost/api/auth/github/callback/`
3. Generate a **client secret** and put both values in `.env`:

   ```env
   GITHUB_CLIENT_ID=Iv1.xxxxxxxxxxxx
   GITHUB_CLIENT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxx
   ```

4. Restart the backend. The flow: SPA calls `GET /api/auth/github/` → Django returns the authorize URL with a **signed `state`** → GitHub redirects back to Django with `?code` → Django exchanges the code **server-side**, reads the verified primary email, issues JWTs and redirects to `http://localhost/auth/callback?access=…&refresh=…`, where the SPA stores the tokens and cleans the URL.

For production, change `BACKEND_PUBLIC_URL`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `MEDIA_PUBLIC_URL` and the GitHub callback URL to your domain.

---

## Payments (test mode)

### Razorpay (recommended in India)

1. Create an account at [razorpay.com](https://razorpay.com) and make sure **Test mode** is on (toggle in the dashboard header).
2. Go to **Account & Settings → API Keys → Generate Test Key**.
3. Put both values in `.env`:

   ```env
   RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
   RAZORPAY_KEY_SECRET=xxxxxxxxxxxxxxxxxxxx
   PAYMENT_PROVIDER=auto   # Razorpay is used whenever its keys are present
   ```

4. Restart: `docker compose up -d --force-recreate backend`. The session page now shows "Secure checkout via Razorpay".

Flow: `POST /api/bookings/` → backend creates a Razorpay **Order** (amount in paise) and returns only the **public** key id + order id → SPA opens Razorpay Checkout → on success the SPA calls `POST /api/bookings/{id}/verify-payment/` with `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature` → the backend recomputes `HMAC_SHA256(order_id + "|" + payment_id, key_secret)` and confirms the booking only if it matches. The key secret never leaves the server. No webhook setup is needed for the demo.

In test mode pay with the UPI id `test@razorpay`, or a test card such as `4100 2800 0000 1007` (expiry `12 26`, CVV `123`), plus any mobile number. Live keys (`rzp_live_…`) are never used in the demo.

### Stripe (alternative)


1. Create a free account at [stripe.com](https://stripe.com) and switch to **Test mode**.
2. Copy the keys from [Dashboard → Developers → API keys](https://dashboard.stripe.com/test/apikeys):

   ```env
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_PUBLISHABLE_KEY=pk_test_...
   ```

3. **Webhook** (optional but recommended). Install the [Stripe CLI](https://stripe.com/docs/stripe-cli) and run:

   ```bash
   stripe login
   stripe listen --forward-to http://localhost/api/webhooks/stripe/
   ```

   Copy the printed `whsec_...` into `STRIPE_WEBHOOK_SECRET` and restart the backend. While `stripe listen` is running, bookings are confirmed by the `checkout.session.completed` event.

4. Without the webhook, the success page still verifies the payment: it calls `POST /api/bookings/<id>/confirm-payment/`, which retrieves the Checkout Session from Stripe and confirms the booking if `payment_status == "paid"`.

Pay with test card `4242 4242 4242 4242`, any future expiry and any CVC.

> Free sessions (`price = 0`) are booked instantly without a payment provider. Paid sessions return `400 payments_unavailable` when no provider is configured.

---

## MinIO

- The `minio` container stores avatars and covers. The backend creates the bucket and a public-read `GetObject` policy on start-up (`python manage.py init_storage`).
- Files are referenced as `http://localhost/minio-media/ahoum-media/<key>` and proxied by Nginx to `minio:9000`.
- Credentials: `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` (default `minioadmin` / `minioadmin`). The API itself talks to MinIO over the private Docker network (`http://minio:9000`).
- The image is Bitnami's pinned, archived build (`bitnamilegacy/minio:2025.7.23-debian-12-r5`) because MinIO stopped publishing official Docker Hub images and binaries in 2025. The application only uses the S3 API, so any S3-compatible store (AWS S3, R2, …) works by changing `MINIO_*` variables.

---

## Demo accounts (created by the seeder)

| Role | Email | Notes |
| --- | --- | --- |
| Admin / creator | `admin@ahoum.dev` / `admin12345` | Django admin at `/admin/` |
| Creator | `maya@ahoum.dev`, `arjun@ahoum.dev`, `luna@ahoum.dev` | Sessions already published |
| User | `demo@ahoum.dev`, `tara@ahoum.dev`, `kabir@ahoum.dev` | Some bookings already made |

These are OAuth users without passwords, so they can't be used on the login page. For API testing (Swagger/curl) generate a JWT:

```bash
docker compose exec backend python manage.py issue_token tara@ahoum.dev
# or create/upgrade a creator:
docker compose exec backend python manage.py issue_token guide@example.com --role creator
```

Paste the access token into Swagger's **Authorize** button.

---

## Example demo flow

1. **Browse** — open http://localhost. Search "sound", filter by *Sound Healing*, sort by price.
2. **Sign in** — click *Sign in* → *Continue with Google* (or GitHub). You land on your dashboard; a JWT is stored and refreshed automatically.
3. **Book a free session** — open *Crystal Bowl Meditation* → **Reserve your free spot** → it appears under **My bookings → Active**.
4. **Book a paid session** — open *Full Moon Sound Bath* → **Book now** → Razorpay Checkout (test UPI `test@razorpay`) → "Payment successful" → booking confirmed.
5. **Cancel** — in *My bookings*, **Cancel booking** → confirm → it moves to *Past & cancelled* and the seat is released.
6. **Profile** — *Dashboard → Profile*: change name/bio and upload an avatar (stored in MinIO).
7. **Become a creator** — click **Upgrade my account** → redirected to the session form.
8. **Create a session** — fill in title, category, future date, price, capacity, cover image → **Publish session** → visible in the catalog.
9. **Manage** — *Creator studio* shows KPIs, your sessions (edit / cancel), **Bookings** per session and a recent-bookings table.
10. **Roles enforced** — a normal user calling `POST /api/sessions/` gets `403`; editing someone else's session gets `403`.

---

## API reference

Base URL `/api/`. Full interactive docs: **`/api/docs/`** (OpenAPI schema at `/api/schema/`).

| Method & path | Auth | Description |
| --- | --- | --- |
| `GET /health/` | public | Liveness + DB check |
| `GET /config/` | public | Which OAuth providers / payment provider are enabled (no secrets) |
| `POST /auth/google/` | public, throttled | `{credential}` → `{access, refresh, user}` |
| `GET /auth/github/` | public, throttled | Returns GitHub authorize URL (signed state) |
| `GET /auth/github/callback/` | public, throttled | GitHub redirect → 302 to SPA with JWTs |
| `POST /auth/refresh/` | refresh token | Rotates the token pair |
| `POST /auth/logout/` | user | Blacklists the refresh token |
| `GET/PATCH /auth/me/` | user | Profile; `multipart/form-data` for avatar (throttled) |
| `POST /auth/become-creator/` | user | Upgrade role to creator |
| `GET /sessions/` | public | Catalog: `?search=&category=&online=1&time=upcoming|past|all&ordering=&mine=1` |
| `POST /sessions/` | creator | Create (multipart with optional `cover_image`) |
| `GET /sessions/{id}/` | public | Detail incl. seats, `my_booking`, `can_manage` |
| `PATCH/DELETE /sessions/{id}/` | owner creator | Update / soft-cancel |
| `GET /categories/` | public | Categories with counts |
| `GET /bookings/?scope=active|past|all` | user | My bookings |
| `POST /bookings/` | user, throttled | `{session}` → `{requires_payment, payment?\|checkout_url?, booking}` |
| `POST /bookings/{id}/cancel/` | owner | Cancel booking |
| `POST /bookings/{id}/verify-payment/` | owner, throttled | Verify Razorpay signature → confirm booking |
| `POST /bookings/{id}/confirm-payment/` | owner | Verify Stripe payment (webhook fallback) |
| `POST /bookings/{id}/abandon/` | owner | Cancel a pending booking (payment window closed) |
| `GET /creator/overview/` | creator | KPI stats + recent bookings |
| `GET /creator/sessions/{id}/bookings/` | owner creator | Attendees of a session |
| `POST /webhooks/stripe/` | Stripe signature | Confirm / cancel bookings |

Errors: `{"detail": "Human readable message", "errors": {"field": ["…"]}}`. Throttled → `429`.

### Roles & permissions

| Action | Anonymous | User | Creator (owner) | Creator (not owner) |
| --- | :---: | :---: | :---: | :---: |
| View catalog / detail | ✅ | ✅ | ✅ | ✅ |
| Book a session | ❌ | ✅ | ❌ (own) | ✅ |
| Create session | ❌ | ❌ (403) | ✅ | ✅ (own) |
| Edit / cancel session | ❌ | ❌ | ✅ | ❌ (403) |
| View creator dashboard | ❌ | ❌ | ✅ | – |
| View session attendees | ❌ | ❌ | ✅ (own) | ❌ (403) |

---

## Tests

```bash
# inside Docker (uses the db service)
docker compose run --rm --entrypoint python backend manage.py test

# locally, with a Python 3.12 venv and PostgreSQL:
cd backend && pip install -r requirements.txt
POSTGRES_HOST=localhost DJANGO_SECRET_KEY=test python manage.py test
```

Covers: profile updates & avatar limits, role escalation protection, JWT logout/blacklist, Google/GitHub endpoints, session CRUD ownership, past-date & capacity validation, booking rules (double booking, sold out, own session, past session), active/past scopes, cancellation, creator stats, Stripe checkout, confirm-payment and webhook events, Razorpay order creation, signature verification (valid / tampered / foreign order), provider API failure, no-provider rejection.

---

## Project structure

```
.
├── docker-compose.yml        # nginx, frontend, backend, db, minio (+ healthchecks)
├── .env.example              # all environment variables, documented
├── Makefile                  # up / down / logs / test / seed / reset
├── nginx/default.conf        # reverse proxy rules
├── backend/
│   ├── Dockerfile            # python:3.12-slim + Gunicorn
│   ├── entrypoint.sh         # wait-db → migrate → cache → static → bucket → seed → serve
│   ├── requirements.txt
│   ├── config/               # settings, urls, wsgi, env helpers
│   ├── seed_assets/          # demo cover images uploaded to MinIO by the seeder
│   └── apps/
│       ├── accounts/         # custom User, OAuth (Google/GitHub), JWT views, profile, permissions, tests
│       ├── marketplace/      # Session model + catalog/CRUD + creator overview  (label: marketplace)
│       └── bookings/         # Booking model, booking flow, Razorpay + Stripe services, webhook
└── frontend/
    ├── Dockerfile            # node build → nginx static
    ├── nginx.conf            # SPA fallback + asset caching
    └── src/
        ├── api/              # axios client (JWT attach + refresh), endpoint modules
        ├── components/       # Navbar, Layout, SessionCard, ProtectedRoute, dialogs, skeletons…
        ├── context/          # AuthContext, ConfigContext
        ├── lib/              # formatting, category visuals
        └── pages/            # Home, SessionDetail, Login, AuthCallback, Dashboard, CreatorDashboard, SessionForm, …
```

> **Note:** the Django app containing sessions is called `marketplace` (Python package `apps.marketplace`, label `marketplace`) because Django's built-in `sessions` app already owns that label. The REST routes are still `/api/sessions/`.

---

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| Port 80 busy | Set `HTTP_PORT=8080` in `.env` and visit `http://localhost:8080` |
| "OAuth is not configured yet" on `/login` | Set `GOOGLE_CLIENT_ID` / `GITHUB_*` and `docker compose up -d --force-recreate backend` |
| Google: `origin_mismatch` | Add `http://localhost` (and your port) to *Authorized JavaScript origins* |
| GitHub: `redirect_uri_mismatch` | Callback must be exactly `${BACKEND_PUBLIC_URL}/api/auth/github/callback/` |
| Images 403 | `docker compose exec backend python manage.py init_storage` |
| `429 Too many requests` | Wait a minute or raise `THROTTLE_*` in `.env` |
| Start from scratch | `docker compose down -v && docker compose up --build` |

## License

MIT — see [LICENSE](LICENSE).
