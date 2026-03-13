# Backend

This service is the internal recognition layer for the private face recognition app.

It does not own authentication, database state, or storage. Those responsibilities live in Supabase and the Next.js app.

The service exposes:

- `GET /health`
- `GET /docs`
- `POST /precheck`
- `POST /enroll`
- `POST /recognize`

Requests must include `x-internal-api-secret`.
If the InsightFace model is missing or cannot warm up, `GET /health` now reports the startup failure category instead of failing silently.

See the repository root [README.md](/Users/jainypatel/Desktop/Facial recognition/README.md) for setup and deployment details.
