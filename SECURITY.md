# Security Controls — Foundera

## Implemented Safeguards
- **HTTP Headers & CORS**: `helmet` (with `crossOriginResourcePolicy: "cross-origin"` for media endpoints) and origin-restricted `cors` via `FRONTEND_ORIGIN`.
- **Input Validation & Body Limits**: Express JSON/URL-encoded payloads capped at `1mb`; all auth, item create/update, verification answer, and `:id` ObjectId params validated with Zod (`Backend/validation/schemas.js`), stripping ASCII control characters and preventing mass-assignment on `PUT /api/items/:id`.
- **Authentication & Authorization**: `bcryptjs` password hashing, configurable JWT expiry (`JWT_EXPIRES_IN`), `authenticateToken` middleware, and per-resource ownership checks on item edits/deletes, agent logs, match lookups, notifications, and ownership verification.
- **Upload Hardening**: `multer` enforces `image/jpeg`, `image/png`, and `image/webp` MIME + extension checks, a `5MB` maximum size, and randomized `crypto.randomUUID()` filenames (`Backend/uploads/upload.js`).
- **Rate Limiting**: `express-rate-limit` on item creation/analysis (`20 / 15m`), verification endpoints (`20 / 15m`), and configurable `RATE_LIMIT_FIND_MATCHES` on `POST /api/items/:id/find-matches`.
- **Privacy Hardening**: Public `GET` item and match endpoints strip `contactName`, `contactPhone`, `privateDetails`, `embedding`, and `aiAttributes.visibleText`. Sensitive categories (`id card`, `wallet`, `bank card`, `passport`) mask descriptions and serve server-side blurred JPEG thumbnails. Verification locks for 24 hours after 2 failed attempts and only releases finder contact details to the claimant upon passing.

## Secret Rotation Note
- `.env` files are excluded via `.gitignore` and must never be committed.
- Because `Backend/.env` existed in earlier commits prior to history cleanup, rotate `MONGO_URI` credentials, `JWT_SECRET`, and `GEMINI_API_KEY` before deploying to production.
