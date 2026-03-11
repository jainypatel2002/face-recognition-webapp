# Private Face Recognition Webapp

Production-oriented private face recognition for consented personal use. The stack is split into a `Next.js` frontend and a `FastAPI` backend, with server-side face detection, embedding extraction, comparison, baseline liveness heuristics, audit logging, and mobile-first camera flows.

## Stack

- Frontend: Next.js App Router, TypeScript, Tailwind CSS, PWA manifest/service worker, proxy-based API access
- Backend: FastAPI, Pydantic, SQLAlchemy 2.0, Alembic, PostgreSQL, cookie auth with CSRF protection
- Recognition: InsightFace detection + embeddings, server-side cosine matching, per-person aggregation, heuristic burst liveness scoring
- Storage: private filesystem storage for normalized captures, encrypted embeddings at rest

## Project layout

```text
backend/
  app/
    api/routes/
    core/
    models/
    schemas/
    services/
  alembic/
  scripts/
  tests/
frontend/
  app/
  components/
  lib/
  public/
  tests/
scripts/
docker-compose.yml
```

## Implemented flows

1. Login with server-set session and CSRF cookies.
2. Dashboard with totals, recent scans, recent enrollments, and recent admin events.
3. People CRUD with active/inactive/archived status management.
4. Guided enrollment:
   - profile creation
   - camera or upload capture
   - precheck before save
   - duplicate-face warning path
   - embedding generation and enrollment logging
5. Live scan:
   - mobile camera view
   - burst capture for baseline liveness
   - strong match / no match / invalid / liveness-failed result states
   - persisted scan logging
6. Logs page for scans, enrollments, and admin events.
7. Settings page for thresholds and capture controls.

## Recognition pipeline

- `detect_face(image)`
- `validate_single_face(image)`
- `extract_embedding(image)`
- `compare_embedding_to_gallery(embedding, gallery)`
- `enroll_face(person_id, image)`
- `recognize_face(image)`

The backend uses `InsightFace` as the primary detector and embedding extractor. Matching uses cosine similarity across all active embeddings, then aggregates per person using a weighted top-score strategy instead of a naive single-vector winner.

### Quality gating

The backend rejects captures with structured reasons:

- `no_face_found`
- `multiple_faces_found`
- `too_blurry`
- `too_dark`
- `face_too_small`
- `extreme_angle`

### Baseline liveness

The current implementation is a baseline, not high-assurance spoof protection. It combines:

- required live-capture source flag
- burst-frame micro-movement analysis
- simple anti-screen texture heuristic
- blur support gating

If liveness falls below threshold, the API returns `liveness_failed` and the UI shows that explicitly.

## Local development

### Prerequisites

- Docker + Docker Compose
- Node 24+
- Python 3.11+
- PostgreSQL 16 if running without Docker

### Environment files

- Backend env example: [backend/.env.example](/Users/jainypatel/Desktop/Facial recognition/backend/.env.example)
- Frontend env example: [frontend/.env.example](/Users/jainypatel/Desktop/Facial recognition/frontend/.env.example)

Fill in at minimum:

- `backend/.env` with a strong `SECRET_KEY`
- optional `EMBEDDING_ENCRYPTION_KEY` for dedicated embedding encryption
- `frontend/.env.local` if you need to override URLs

### Run with Docker

```bash
docker compose up --build
```

Frontend: `http://localhost:3000`

Backend: `http://localhost:8000`

### Run without Docker

Backend:

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
uvicorn app.main:app --reload
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

## Migrations

Initial migration file:

- [backend/alembic/versions/0001_initial.py](/Users/jainypatel/Desktop/Facial recognition/backend/alembic/versions/0001_initial.py)

Commands:

```bash
cd backend
alembic upgrade head
alembic revision --autogenerate -m "describe change"
```

Helper script:

```bash
./scripts/migrate.sh
```

## Admin bootstrap

Create or update an admin user:

```bash
cd backend
python -m scripts.create_admin --email admin@example.com --password "change-me-now"
```

Wrapper:

```bash
./scripts/create-admin.sh admin@example.com "change-me-now"
```

## Tests

Backend:

```bash
cd backend
pytest
```

Frontend component tests:

```bash
cd frontend
npm test
```

Frontend e2e:

```bash
cd frontend
npm run test:e2e
```

## API surface

Auth:

- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/me`

People:

- `GET /api/people`
- `POST /api/people`
- `GET /api/people/{id}`
- `PATCH /api/people/{id}`
- `DELETE /api/people/{id}`

Enrollment:

- `POST /api/people/{id}/enrollments/capture`
- `POST /api/people/{id}/enrollments/upload`
- `GET /api/people/{id}/enrollments`
- `DELETE /api/enrollments/{id}`

Recognition:

- `POST /api/recognition/scan`
- `POST /api/recognition/precheck`
- `GET /api/recognition/settings`

Logs:

- `GET /api/logs/scans`
- `GET /api/logs/enrollments`
- `GET /api/logs/admin`

Admin:

- `GET /api/settings`
- `PATCH /api/settings`

Health:

- `GET /healthz`
- `GET /api/dashboard/summary`

## Deployment notes

- Camera access requires HTTPS in production. `localhost` is acceptable for development, but production deployments must terminate TLS before the browser session.
- Keep backend storage on a private volume. Do not mount `backend/storage/private` behind a public static file server.
- Pre-download InsightFace model assets into `backend/model-cache` or allow one-time startup download in environments with outbound network access.
- Use strong secrets for `SECRET_KEY` and `EMBEDDING_ENCRYPTION_KEY`.
- Run Alembic migrations as part of deployment before starting the backend container.
- For multi-instance deployments, move rate limiting and session invalidation to shared infrastructure such as Redis or the database.

## Startup helpers

- [scripts/dev-up.sh](/Users/jainypatel/Desktop/Facial recognition/scripts/dev-up.sh)
- [scripts/migrate.sh](/Users/jainypatel/Desktop/Facial recognition/scripts/migrate.sh)
- [scripts/create-admin.sh](/Users/jainypatel/Desktop/Facial recognition/scripts/create-admin.sh)

## Known limitations

- The current liveness layer is deliberately described as baseline-only. It is useful for obvious low-effort replay resistance, but it is not a substitute for a dedicated anti-spoof model or challenge-response flow.
- The matching gallery is loaded and compared in application memory. This is acceptable for private/personal scale, but not optimized for large galleries.
- Local development relies on model availability. The first model warmup may require downloads unless the cache is already populated.
- The frontend e2e suite uses route mocks for browser-only flow coverage; it does not replace full integration testing against a running backend with real models.

## Future improvements

- Replace heuristic liveness with a dedicated anti-spoof model and explicit challenge mode.
- Move encrypted embeddings to `pgvector` with approximate nearest-neighbor indexing for larger galleries.
- Add object storage integration with application-level encryption and retention policies.
- Add operator-specific permissions and more granular audit review tools.
- Add background cleanup for stale temporary captures and model health telemetry.

