# Private Face Recognition Webapp

Production-oriented face recognition for private, consented personal use. The app is split into:

- `frontend/`: Next.js App Router app, mobile-first UI, Supabase Auth integration, secure route handlers, PWA shell
- `backend/`: internal FastAPI recognition service for face detection, quality checks, baseline liveness, and embedding extraction
- `supabase/`: SQL migrations, RLS policies, vector search functions, bucket setup

## Architecture

### System of record

Supabase is the system of record for:

- authentication via Supabase Auth
- operator/admin profiles in `public.profiles`
- enrolled people and settings in Postgres
- biometric image storage in private Storage buckets
- scan and enrollment logs in Postgres
- embedding persistence in `public.face_embeddings`

### Runtime flow

1. The browser captures a frame with `getUserMedia`.
2. The Next.js app sends the image to secure route handlers under `frontend/app/api`.
3. Those route handlers verify the Supabase session and role.
4. The route handlers forward the capture to the internal FastAPI recognition service with `INTERNAL_API_SECRET`.
5. The recognition service performs:
   - face detection
   - single-face validation
   - blur/brightness/face-size/pose checks
   - baseline liveness scoring
   - embedding extraction with InsightFace
6. The Next.js route handler persists images, vectors, people metadata, and logs to Supabase.
7. Matching and duplicate detection run against Supabase Postgres with `pgvector` RPC functions.

### Why `pgvector`

This implementation uses `pgvector` on Supabase because it keeps the embedding search close to the system of record, avoids shipping gallery embeddings into application memory for every request, and keeps thresholded similarity matching maintainable through SQL RPC functions.

## Stack

- Frontend: Next.js App Router, TypeScript, Tailwind CSS
- Auth/session: Supabase Auth with SSR-aware cookie handling
- Backend storage and data: Supabase Postgres + Storage
- Embeddings: `pgvector`
- Recognition service: FastAPI + InsightFace + OpenCV + Pillow + NumPy
- Tests: Vitest, Playwright, Pytest

## Routes

- `/signup`
- `/login`
- `/auth/callback`
- `/dashboard`
- `/people`
- `/people/[id]`
- `/enroll`
- `/scan`
- `/logs`
- `/settings`

## Workflow model

- `/scan`
  - quick recognition only
  - capture or upload one face
  - if a match is found, show the person clearly and link to their record
  - if no match is found, admins can add that captured face as a new person without starting over
- `/enroll`
  - intentional enrollment for a new person
  - collect 3 to 5 good photos in one save flow
  - save the person profile, photos, embeddings, and logs together
- `/people`
  - manage saved people
  - review profile details, photos, embeddings, and related history

## Custom ID

- The database field is still `reference_code`.
- The UI now calls it `Custom ID (optional)`.
- Users do not need to understand or fill this field to save a person.
- If supplied, the backend validates uniqueness and returns a friendly error if it is already in use.
- If left empty, the save is not blocked.

## Roles

- `admin`
  - full CRUD on people
  - enroll faces
  - scan
  - review logs
  - update settings
- `operator`
  - scan
  - review permitted people/log data
  - no destructive enrollment or settings actions

## Supabase schema

The migration set is:

- [202603120001_initial_schema.sql](/Users/jainypatel/Desktop/Facial recognition/supabase/migrations/202603120001_initial_schema.sql)
- [202603120002_secure_signup_and_profile_sync.sql](/Users/jainypatel/Desktop/Facial recognition/supabase/migrations/202603120002_secure_signup_and_profile_sync.sql)
- [202603120003_capture_source_tracking.sql](/Users/jainypatel/Desktop/Facial recognition/supabase/migrations/202603120003_capture_source_tracking.sql)

It creates:

- `profiles`
- `people`
- `person_images`
- `face_embeddings`
- `scan_logs`
- `enrollment_logs`
- `app_settings`
- private buckets `person-enrollments` and `scan-captures`
- `handle_new_user()` trigger for `auth.users -> profiles`
- `match_face_embeddings()` and `find_duplicate_face_embeddings()` vector RPC functions

The workflow refactor in this README does not require a new schema migration. Existing tables and buckets stay in place.

## Signup and onboarding

- Public signup lives at `/signup` and creates users through Supabase Auth, not through a frontend-only stub.
- New public signups are always provisioned as `operator`. Open signup never trusts a client-submitted role.
- `public.handle_new_user()` still provisions `public.profiles`, and the Next.js signup route also backfills the profile immediately so new users do not hit a missing-profile state.
- If Supabase email confirmation is enabled, signup ends in a confirmation state and the email link returns through `/auth/callback`.
- If email confirmation is disabled, Supabase returns a session and the app redirects straight to `/dashboard`.
- Brand-new users with no data land on a welcome state in `/dashboard` instead of an empty or broken screen.

## Auth and key handling

### Browser-safe

The browser only uses:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### Server-only

Only Next.js route handlers and admin scripts use:

- `SUPABASE_SERVICE_ROLE_KEY`
- `RECOGNITION_SERVICE_URL`
- `INTERNAL_API_SECRET`

The service role key is never exposed to the client bundle.

## Local Setup

1. Create a Supabase project.
   Copy values from Supabase Dashboard -> Project Settings -> API.
2. Copy the Project URL.
3. Copy the anon key.
4. Copy the service role key.
5. Create `.env.local` from `.env.example`.

```bash
cp frontend/.env.example frontend/.env.local
```

6. Paste the values into `frontend/.env.local`.
   Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RECOGNITION_SERVICE_URL`, and `INTERNAL_API_SECRET`.
   `frontend/.env.local` is the canonical file; the provided npm scripts can also fall back to a repo-root `.env.local` if you already created one there.
   Set `RECOGNITION_SERVICE_URL=http://127.0.0.1:8000`.
   `INTERNAL_API_SECRET` is required and must match the backend value exactly.
7. Restart the dev server after changing env files.
8. In Supabase Auth settings, add `http://localhost:3000/auth/callback` to the allowed redirect URLs if email confirmation is enabled.
9. Decide whether local email confirmation is on or off in Supabase Dashboard -> Authentication -> Providers -> Email.
   This repo handles both modes; the setting is not hard-coded in the repo itself.
10. Verify the app loads.
   Start the app and open `http://localhost:3000/login` or `http://localhost:3000/dashboard`.

### Backend setup

Copy [backend/.env.example](/Users/jainypatel/Desktop/Facial recognition/backend/.env.example) to `backend/.env` and set the same `INTERNAL_API_SECRET` used in `frontend/.env.local`.
The backend reads `backend/.env` relative to the backend directory regardless of your current shell location.
For list-based backend settings, both JSON arrays and comma-separated values are supported.
Recommended local values:

```env
FRONTEND_ORIGINS=["http://localhost:3000","http://127.0.0.1:3000"]
ONNX_PROVIDERS=["CPUExecutionProvider"]
```

Equivalent comma-separated values also work:

```env
FRONTEND_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
ONNX_PROVIDERS=CPUExecutionProvider
```

### Apply the schema

With `psql`:

```bash
export SUPABASE_DB_URL="postgresql://..."
./scripts/migrate.sh
```

Optional seed SQL:

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
```

### Create the first admin

Use the bootstrap script after setting the frontend env vars:

```bash
./scripts/create-admin.sh admin@example.com 'StrongPassword123!' --full-name 'Primary Admin'
```

This creates or updates the Supabase Auth user and ensures the matching `profiles` row is set to `admin`.
Public signup should not be used to create admins.

### Install dependencies

Frontend:

```bash
cd frontend
npm install
```

Backend:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
```

## Run the recognition backend locally

1. Go to the backend folder.

```bash
cd backend
```

2. Create and activate a virtualenv if you have not already.

```bash
python3 -m venv .venv
source .venv/bin/activate
```

3. Install backend dependencies.

```bash
pip install -e ".[dev]"
```

4. Create `backend/.env` from [backend/.env.example](/Users/jainypatel/Desktop/Facial recognition/backend/.env.example).

```bash
cp .env.example .env
```

5. Set these backend values.
   Use the same `INTERNAL_API_SECRET` you put in `frontend/.env.local`.
   Keep `RECOGNITION_HOST=127.0.0.1` and `RECOGNITION_PORT=8000` for local development.
   Set `FRONTEND_ORIGINS` to either `["http://localhost:3000","http://127.0.0.1:3000"]` or `http://localhost:3000,http://127.0.0.1:3000`.

6. Start the backend.

Preferred root-level helper:

```bash
npm run dev:backend
```

Manual `uvicorn` command:

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Optional `fastapi dev` command:

```bash
npm run dev:backend:fastapi
```

7. Confirm the backend is alive.

```bash
npm run dev:check-recognition
```

Then open [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health) and [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs).

8. Start the frontend in a second terminal.

```bash
npm run dev:frontend
```

Optional combined local dev runner:

```bash
npm run dev:all
```

### Notes for first startup

- The recognition backend warms up InsightFace on startup.
- If `backend/model-cache/models/buffalo_l` is missing, the first successful warmup will download the model from GitHub and cache it locally.
- If the model download fails, the backend now stays reachable at `/health` and `/docs`, reports `MODEL_DOWNLOAD_FAILED`, and returns a structured 503 for scan and enrollment requests instead of crashing with a vague error.

### Troubleshooting the recognition backend

- Backend not starting: confirm `backend/.env` exists, `INTERNAL_API_SECRET` is set, and `backend/.venv` was created with `pip install -e ".[dev]"`.
- Invalid CORS or provider config: if startup reports `Invalid FRONTEND_ORIGINS` or `Invalid ONNX_PROVIDERS`, use either a JSON array or comma-separated values in `backend/.env`, then rerun `npm run dev:backend`.
- Wrong `uvicorn` import path: use `uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload` from `backend/`, or use `npm run dev:backend` from the repo root.
- Port `8000` already in use: stop the other process or change the conflicting service before retrying.
- Secret mismatch: if scan or enrollment returns `RECOGNITION_SECRET_MISMATCH`, make `INTERNAL_API_SECRET` identical in `frontend/.env.local` and `backend/.env`, then restart both services.
- Frontend cannot connect: if scan shows `CONNECTION_REFUSED`, start the backend on `http://127.0.0.1:8000`, then recheck `/health`.
- Backend is reachable but not ready: open `/health` and look for `startup_error_category` such as `MODEL_DOWNLOAD_FAILED` or `MODEL_INIT_FAILED`.
- Missing Python dependency: recreate the backend virtualenv and reinstall with `cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -e ".[dev]"`.
- First run cannot download the model: connect to the internet once so InsightFace can populate `backend/model-cache`, then restart the backend.
- Matplotlib cache warnings: the helper scripts set `MPLCONFIGDIR` automatically to a writable backend cache directory.

### Run both services with Docker

After creating `frontend/.env.local` and `backend/.env`:

```bash
docker compose up --build
```

### Verify the end-to-end flow

1. Open `http://localhost:3000/signup`
2. Create a new operator account
3. If email confirmation is enabled, click the link from your inbox and let it return through `/auth/callback`
4. Sign in at `http://localhost:3000/login` if the flow did not auto-login
5. Confirm the new user lands on `/dashboard` without a missing-profile or unauthorized error
6. Sign in as the seeded admin
7. Create a person in `/enroll`
8. Capture or upload 3 to 5 enrollment images and save the enrollment
9. Confirm the duplicate warning path if a likely match exists
10. Run a scan in `/scan`
11. If the scan is unknown, use `Add as new person` and save from the same captured image
12. Review `/people` and `/logs`
13. Update `/settings`

## Troubleshooting signup

- If signup succeeds in Supabase Auth but the dashboard redirects back to `/login`, rerun [migrate.sh](/Users/jainypatel/Desktop/Facial recognition/scripts/migrate.sh) so the secure `handle_new_user()` migration is applied.
- If a specific auth user is missing `public.profiles`, sign in once through the app or rerun [seed.sql](/Users/jainypatel/Desktop/Facial recognition/supabase/seed.sql) for the first admin; the signup/login server flow will also backfill the missing row.
- If email links do not return to the app, verify `http://localhost:3000/auth/callback` and your production callback URL are allowed in Supabase Auth redirect settings.

## Recognition service contract

Internal endpoints exposed by `backend`:

- `GET /health`
- `POST /precheck`
- `POST /enroll`
- `POST /recognize`

All write-capable application flows must go through the Next.js server routes, not directly from the browser.

## Storage behavior

Private buckets:

- `person-enrollments`
- `scan-captures`

The app stores normalized JPEG output from the recognition service, not the raw browser file, so EXIF orientation and metadata are stripped before persistence.

## How saving works and how to verify it

### Save modes

- Scan submission from `/scan`
  - writes a `scan_logs` row for every recognition attempt
  - stores `capture_mode` as `live_camera` or `file_upload`
  - optionally uploads the normalized JPEG into `scan-captures` when `store_scan_captures` is enabled
  - returns structured workflow fields including `result_type`, `message`, `matched_person`, `scan_log_id`, and `next_action`
- Enrollment save from `/enroll`, `/people/[id]`, or `save-no-match-as-person`
  - uploads the normalized JPEG into `person-enrollments`
  - creates a `person_images` row with `storage_bucket`, `storage_path`, and `source_type`
  - creates the matching `face_embeddings` row
  - writes an `enrollment_logs` row
  - if the save started from a scan no-match, the enrollment log metadata keeps the `scan_log_id` linkage

### Where to review saved data

- Person detail page
  - `/people/[id]`
  - shows every saved enrollment image thumbnail, source, timestamp, storage path, and embedding status
- Logs page
  - `/logs`
  - shows recognition attempts, result type, source, capture-stored status, rejection reason, and saved-capture previews when present
- Dashboard and scan page
  - show recent activity summaries for faster spot checks

### Local verification steps

1. Sign in as an `admin`.
2. Run the schema migrations, including [202603120003_capture_source_tracking.sql](/Users/jainypatel/Desktop/Facial recognition/supabase/migrations/202603120003_capture_source_tracking.sql).
3. Open `/enroll`, enter only the name plus any optional fields you want, upload or capture 3 to 5 clear face photos, then click `Save enrollment`.
4. Open `/people/[id]` for that person and confirm the saved thumbnails, `source_type`, timestamps, and embedding badges are visible.
5. Open `/scan`, capture or upload a photo for that same person, then click `Submit scan`.
6. Confirm the result card clearly shows the matched person, confidence, and a `View person` action.
7. Open `/scan` again with a different face that is not enrolled and click `Submit scan`.
8. Confirm the result card says `No match found`, then click `Add as new person`, enter a name, and save.
9. Open `/people` and confirm the newly added person appears in the list.
10. Open `/logs` and confirm the scan entry shows:
   - result type
   - source (`live_camera` or `file_upload`)
   - whether the capture was stored
   - rejection reason or matched person
11. Open `/logs` again and confirm the enrollment history includes the manual enrollment and the no-match-to-person save.
12. In Supabase Storage, verify:
   - `person-enrollments` contains enrollment images
   - `scan-captures` contains stored scan captures when `store_scan_captures = true`
13. In Supabase SQL or Table Editor, verify:
   - `public.person_images` rows include `storage_bucket`, `storage_path`, and `source_type`
   - `public.face_embeddings` rows exist for saved enrollment images
   - `public.scan_logs` rows include `capture_mode`, `capture_storage_bucket`, and `capture_storage_path`
   - `public.enrollment_logs` rows exist for enrollment saves

## Tests

Frontend unit tests:

```bash
cd frontend
npm test
```

Frontend e2e:

```bash
cd frontend
npm run test:e2e
```

Backend tests:

```bash
cd backend
source .venv/bin/activate
pytest
```

## Deployment

See [deployment.md](/Users/jainypatel/Desktop/Facial recognition/docs/deployment.md).

Short version:

- deploy `frontend` to Vercel or another Node-capable platform
- deploy `backend` as a private container service
- point `RECOGNITION_SERVICE_URL` at the private backend URL
- keep `SUPABASE_SERVICE_ROLE_KEY` server-side only
- add the production app URL and auth callback URL to Supabase Auth
- ensure HTTPS in production because browser camera access requires a secure context

## Known limitations

- Lighting, occlusion, motion blur, and off-angle captures materially affect match quality.
- Liveness is baseline heuristic liveness, not high-assurance anti-spoofing.
- Mobile camera quality varies widely by device and browser.
- Browser camera access requires HTTPS in production.
- Recognition confidence is probabilistic and should not be treated as certainty.
