# Deployment Guide

## Frontend

Recommended target: Vercel.

Required environment variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `RECOGNITION_SERVICE_URL`
- `INTERNAL_API_SECRET`

Vercel notes:

- keep `SUPABASE_SERVICE_ROLE_KEY` in server-only env configuration
- add the production URL and any preview callback URLs in Supabase Auth
- camera access in mobile Safari/Chrome requires HTTPS

## Recognition service

Deploy `backend` as a private or internal service reachable from the frontend server runtime.

Required env:

- `INTERNAL_API_SECRET`
- `FRONTEND_ORIGIN`
- `FACE_MODEL_NAME`
- `FACE_MODEL_DIR`
- `FACE_MODEL_DET_SIZE`
- `ONNX_PROVIDERS`

Container build:

```bash
docker build -t private-face-recognition-backend ./backend
```

Health check:

- `GET /health`

## Supabase

1. Apply every file in [supabase/migrations](/Users/jainypatel/Desktop/Facial recognition/supabase/migrations) in order, or run [migrate.sh](/Users/jainypatel/Desktop/Facial recognition/scripts/migrate.sh)
2. Confirm private buckets exist:
   - `person-enrollments`
   - `scan-captures`
3. Confirm the `handle_new_user()` trigger is present
4. Confirm `/auth/callback` is in Supabase Auth redirect URLs for every deployed origin
5. Seed the first admin with [seed-admin.mjs](/Users/jainypatel/Desktop/Facial recognition/frontend/scripts/seed-admin.mjs) or [seed.sql](/Users/jainypatel/Desktop/Facial recognition/supabase/seed.sql)
6. Keep public signup on the safe default `operator` role; promote admins only through a privileged script or SQL path

## Production checklist

- Rotate a strong `INTERNAL_API_SECRET`
- Verify the service role key is not exposed to the browser bundle
- Confirm RLS is enabled on all biometric tables
- Verify bucket visibility is private
- Confirm auth redirect URLs are correct
- Test mobile login, intentional enrollment, known-person scan, and no-match-to-add-person on HTTPS
- Validate signed URL generation for any stored thumbnails
- Confirm inactive users cannot access protected routes
- Confirm inactive or archived people do not produce live matches
