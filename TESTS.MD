# Foundera — Unit, Integration & Deployment Test Report

## 1. Executive Summary

| Check / Suite | Runner / Command | Files | Result | Duration / Notes |
| --- | --- | --- | --- | --- |
| **Backend Unit & HTTP Integration Suite** | `npm test` (`vitest run`) | 4 test files | **35 / 35 passed (0 failed, 0 skipped)** | `5.14s` total (`@google/genai` & DB mocked, offline deterministic) |
| **Frontend Static Lint** | `npm run lint:frontend` (`eslint .`) | 16 JS/JSX files | **Passed (0 errors, 0 warnings)** | Covers all `Frontend/vite-project/src/` components, pages, and hooks |
| **Frontend Production Build** | `npm run build:frontend` (`vite build`) | 72 modules | **Passed (`dist/` built)** | `vite v8.0.7`, `394ms` (`index-DxxIuo0I.css`, `index-BzAy8aBX.js`) |
| **Live Vercel Image & API Verification** | Node `fetch` probe on live URLs | Production frontend + backend | **18 / 21 item images `200 OK`** | 14 Cloudinary + 4 persisted `/uploads/*.webp` return `200`; 3 legacy ephemeral `/tmp` entries gracefully render `Image unavailable` fallback |

> Note: [Backend/tests/matching.test.js](Backend/tests/matching.test.js) is a separate live `node:test` script (spawns `server.js` against live MongoDB Atlas + Gemini API) and is intentionally excluded from offline `vitest` CI runs (`include: ["tests/**/*.test.mjs"]` in [Backend/vitest.config.js](Backend/vitest.config.js)).

---

## 2. Issues Found & Cleaned During Testing

1. **Serverless `/uploads/...` persistence (`404` after Vercel cold starts):**
   - Added [Backend/models/UploadAsset.js](Backend/models/UploadAsset.js), `persistUploadedFile()` in [Backend/uploads/upload.js](Backend/uploads/upload.js), MongoDB asset fallback in `GET /uploads/:filename` ([Backend/server.js](Backend/server.js)) and [Backend/utils/imageLoader.js](Backend/utils/imageLoader.js), plus one-time sync script [Backend/scripts/syncUploadsToDb.js](Backend/scripts/syncUploadsToDb.js).
2. **Frontend broken-image fallback & URL normalization:**
   - Updated `resolveImageUrl` in [Frontend/vite-project/src/config/api.js](Frontend/vite-project/src/config/api.js) to rewrite legacy `localhost`/`127.0.0.1` image URLs to `API_BASE_URL` and support `data:` URIs.
   - Added `onError` fallbacks in [ItemCard.jsx](Frontend/vite-project/src/components/ItemCard.jsx), [ItemDetailsPage.jsx](Frontend/vite-project/src/pages/ItemDetailsPage.jsx), and [MatchesPage.jsx](Frontend/vite-project/src/pages/MatchesPage.jsx).
3. **ESLint `react-hooks/set-state-in-effect` error in `ItemCard.jsx`:**
   - Replaced `useEffect` state reset with `failedSrc !== resolvedImage` comparison so ESLint passes with 0 errors and 0 warnings.
4. **Mongoose `findOneAndUpdate` deprecation warning:**
   - Replaced `{ new: true }` with `{ returnDocument: "after" }` in [Backend/uploads/upload.js](Backend/uploads/upload.js) and [Backend/scripts/syncUploadsToDb.js](Backend/scripts/syncUploadsToDb.js).
5. **Test-time Express server bootstrap & sandbox TCP socket isolation:**
   - Guarded `startServer()` and DB pre-check in [Backend/server.js](Backend/server.js) with `isTestEnv` (`VITEST || NODE_ENV === "test"`), allowing integration tests to import `app` without binding port `3000`.
   - Built an in-memory Node `IncomingMessage`/`ServerResponse` dispatcher (`requestApp`) in [Backend/tests/httpIntegration.test.mjs](Backend/tests/httpIntegration.test.mjs) so HTTP integration tests run cleanly in sandboxed environments where TCP loopback binds raise `EACCES`.
   - Fixed `Match.findById(...).populate(...)` and `AgentLog.create` mocks in [Backend/tests/httpIntegration.test.mjs](Backend/tests/httpIntegration.test.mjs) for `/api/matches/:id/mark-returned`.

---

## 3. Unit Test Breakdown by Suite & Module

### 3.1 `Backend/tests/scoringAndPrivacy.test.mjs` — 11 / 11 Passed (`20ms`)
Modules covered: `Backend/agents/matchingAgent.js`, `Backend/utils/privacy.js`, `Backend/models/Item.js`, `Backend/models/Match.js`.

| # | Test Case | Module Under Test | Result |
| --- | --- | --- | --- |
| 1 | `cosineSimilarity` returns 1 for identical vectors and 0 for orthogonal/empty | `agents/matchingAgent.js` | Passed |
| 2 | `computeLocalScore` attribute overlap & time fit improve score | `agents/matchingAgent.js` | Passed |
| 3 | Brand mismatch caps score at 45 only when both brands exist | `agents/matchingAgent.js` | Passed |
| 4 | `computeFinalScore` caps at 74 when image `sameItem === false` | `agents/matchingAgent.js` | Passed |
| 5 | `selectShortlisted` enforces threshold `>= 60` and top-3 limit | `agents/matchingAgent.js` | Passed |
| 6 | Evidence sanitizer removes expected secrets & `sanitizePublicText` strips phones | `utils/privacy.js` | Passed |
| 7 | `findMatches` excludes same-owner candidates | `agents/matchingAgent.js` | Passed |
| 8 | `findMatches` upserts `Match` with no duplicates on repeated calls | `agents/matchingAgent.js`, `models/Match.js` | Passed |
| 9 | `toPublicItemDTO` never returns phone/contact/privateDetails/visibleText | `utils/privacy.js` | Passed |
| 10 | `toPublicItemDTO` redirects sensitive items to `/api/items/:id/thumbnail` | `utils/privacy.js` | Passed |
| 11 | `maskSensitiveDescription` & `getSensitiveInfo` detect ID/bank cards | `utils/privacy.js` | Passed |

### 3.2 `Backend/tests/verificationAndAuth.test.mjs` — 11 / 11 Passed (`48ms`)
Modules covered: `Backend/middleware/auth.js`, `Backend/controllers/matchController.js`, `Backend/controllers/verificationController.js`, `Backend/agents/verificationAgent.js`, `Backend/models/Verification.js`, `Backend/models/AgentLog.js`, `Backend/models/Notification.js`.

| # | Test Case | Module Under Test | Result |
| --- | --- | --- | --- |
| 1 | `authenticateToken` rejects missing/malformed tokens with 401 | `middleware/auth.js` | Passed |
| 2 | `findMatchesForItem` enforces ownership (`403`) & handles missing item (`404`) | `controllers/matchController.js` | Passed |
| 3 | `startVerification` rejects non-claimant with `403` | `controllers/verificationController.js` | Passed |
| 4 | `startVerification` returns 3 questions without expected answers | `controllers/verificationController.js`, `agents/verificationAgent.js` | Passed |
| 5 | `generateQuestions` strips code fences & uses non-public attributes | `agents/verificationAgent.js` | Passed |
| 6 | `gradeAnswers` validates Gemini JSON and falls back cleanly on error | `agents/verificationAgent.js` | Passed |
| 7 | `submitVerificationAnswers` passes when >= 2/3 pass, verifies match, notifies finder | `controllers/verificationController.js` | Passed |
| 8 | `submitVerificationAnswers` handles fail on 1st attempt & partial match | `controllers/verificationController.js` | Passed |
| 9 | `submitVerificationAnswers` locks claimant for 24h after 2 failed attempts | `controllers/verificationController.js`, `models/Verification.js` | Passed |
| 10 | Locked claimant cannot verify before lock expiry (`423`) | `controllers/verificationController.js` | Passed |
| 11 | `getVerifiedFinderContact` reveals finder contact only when `status === "verified"` | `controllers/verificationController.js` | Passed |

### 3.3 `Backend/tests/modulesUnit.test.mjs` — 9 / 9 Passed (`386ms`)
Modules covered: `validation/schemas.js`, `agents/intakeAgent.js`, `agents/embeddingService.js`, `agents/notificationAgent.js`, `agents/orchestrator.js`, `utils/imageLoader.js`, `uploads/upload.js`, `controllers/userController.js`, `controllers/itemController.js`, `controllers/matchController.js`, `models/UploadAsset.js`, `models/User.js`.

| # | Test Case | Modules Under Test | Result |
| --- | --- | --- | --- |
| 1 | `sanitizePlainString` & Zod schemas enforce email normalization, strict update fields, and bounds | `validation/schemas.js` | Passed |
| 2 | `validateBody` & `validateObjectIdParam` reject invalid payloads and ObjectIds (`400`) | `validation/schemas.js` | Passed |
| 3 | `analyzeItemImage` loads DB-persisted uploads, strips code fences, and falls back safely | `agents/intakeAgent.js`, `utils/imageLoader.js` | Passed |
| 4 | `ensureItemEmbedding` reuses cached unchanged `embeddingText` & recomputes when stale | `agents/embeddingService.js` | Passed |
| 5 | `notifyMatch` notifies both owners and prevents duplicate notifications | `agents/notificationAgent.js`, `models/Notification.js` | Passed |
| 6 | `loadImageBytes`, `persistUploadedFile`, and `uploadSingleImage` handle HTTP/DB/JSON cleanly | `utils/imageLoader.js`, `uploads/upload.js` | Passed |
| 7 | `createUser` rejects duplicate email (`400`); `loginUser` verifies bcrypt and issues JWT | `controllers/userController.js`, `models/User.js` | Passed |
| 8 | `getItems` pagination + privacy DTO, `updateItem`/`deleteItem` 403 checks, `getItemThumbnail` 404 | `controllers/itemController.js` | Passed |
| 9 | `getMyMatches` computes `sharedAttributes`, `markNotificationRead` enforces owner 403, `runPipeline` guard | `controllers/matchController.js`, `agents/orchestrator.js` | Passed |

---

## 4. Integration Test Breakdown (`Backend/tests/httpIntegration.test.mjs`) — 4 / 4 Passed (`700ms`)

Exercises the full Express `app` HTTP stack ([Backend/server.js](Backend/server.js), [Backend/routes/userRoutes.js](Backend/routes/userRoutes.js), [Backend/routes/itemRoutes.js](Backend/routes/itemRoutes.js), `helmet`, `cors`, `express.json`, `express-rate-limit`, `validateBody`, `validateObjectIdParam`, `authenticateToken`, controllers, and models):

| # | Integration Scenario | Endpoints & Middleware Verified | Result |
| --- | --- | --- | --- |
| 1 | Security headers, CORS enforcement, health check & 404 handling | `GET /` (`200`), `helmet` headers, `CORS` allow vs reject (`500`), unknown route (`404`) | Passed |
| 2 | Full auth + item CRUD lifecycle with Zod validation & ownership enforcement | `POST /users/register` (`400`/`201`), `POST /users/login` (`200`), `POST /api/items` (`401`/`403`/`201`), `GET /api/items` privacy redaction, invalid ID (`400`), non-owner `PUT`/`DELETE` (`403`), owner `PUT`/`DELETE` (`200`) | Passed |
| 3 | Persistent serverless upload serving from MongoDB `UploadAsset` | `GET /uploads/:filename` (`200` + exact bytes + `Content-Type` + `immutable` cache vs `404`) | Passed |
| 4 | Verified match return workflow across participants | `POST /api/matches/:id/mark-returned` (`403` stranger, `200` participant sets both items to `claimed`) | Passed |

---

## 5. Module Coverage Matrix

| Layer | Module Path | Unit Tested | Integration / Build Verified |
| --- | --- | --- | --- |
| **Agents** | `Backend/agents/intakeAgent.js` | `modulesUnit.test.mjs` | — |
| **Agents** | `Backend/agents/embeddingService.js` | `modulesUnit.test.mjs` | — |
| **Agents** | `Backend/agents/matchingAgent.js` | `scoringAndPrivacy.test.mjs` | `matching.test.js` (live E2E script) |
| **Agents** | `Backend/agents/verificationAgent.js` | `verificationAndAuth.test.mjs` | — |
| **Agents** | `Backend/agents/notificationAgent.js` | `modulesUnit.test.mjs` | `matching.test.js` (live E2E script) |
| **Agents** | `Backend/agents/orchestrator.js` | `modulesUnit.test.mjs` | — |
| **Controllers** | `Backend/controllers/userController.js` | `modulesUnit.test.mjs` | `httpIntegration.test.mjs` |
| **Controllers** | `Backend/controllers/itemController.js` | `modulesUnit.test.mjs` | `httpIntegration.test.mjs` |
| **Controllers** | `Backend/controllers/matchController.js` | `verificationAndAuth.test.mjs`, `modulesUnit.test.mjs` | `httpIntegration.test.mjs` |
| **Controllers** | `Backend/controllers/verificationController.js` | `verificationAndAuth.test.mjs` | `httpIntegration.test.mjs` (`/mark-returned`) |
| **Routes & App** | `Backend/server.js`, `Backend/routes/userRoutes.js`, `Backend/routes/itemRoutes.js` | — | `httpIntegration.test.mjs` |
| **Security & Validation** | `Backend/middleware/auth.js`, `Backend/validation/schemas.js` | `verificationAndAuth.test.mjs`, `modulesUnit.test.mjs` | `httpIntegration.test.mjs` |
| **Uploads & Utils** | `Backend/uploads/upload.js`, `Backend/utils/imageLoader.js`, `Backend/utils/privacy.js` | `scoringAndPrivacy.test.mjs`, `modulesUnit.test.mjs` | `httpIntegration.test.mjs` (`/uploads/:filename`) |
| **Models** | `User.js`, `Item.js`, `Match.js`, `Verification.js`, `Notification.js`, `AgentLog.js`, `UploadAsset.js` | Mocked across all 4 suites | Schema indexes & DTO contracts verified |
| **Frontend (`src/`)** | `App.jsx`, `main.jsx`, `config/api.js`, `context/*`, `components/*`, `pages/*` | Static analysis via `eslint .` | `vite build` (`72` modules, `0` errors) + live Vercel probe |

---

## 6. How to Reproduce Locally

```bash
# 1. Run all mocked backend unit & HTTP integration tests (offline, no API key needed)
npm test

# 2. Lint all frontend files (0 errors, 0 warnings expected)
npm run lint:frontend

# 3. Build frontend production bundle
npm run build:frontend
```
