# Semester Quest backend foundation — Phase 1

Phase 1 adds the server foundation only. It does not add PDF processing, Gemini tutoring, or frontend API integration.

## Implemented

- Cloudflare Worker entry point at `worker/src/index.ts`.
- `GET /health` health endpoint.
- `POST /api/auth/guest` secure demo-session creation.
- `GET /api/auth/session` server-verified session lookup.
- `POST /api/auth/logout` session revocation.
- D1 migration `worker/migrations/0001_initial.sql`.
- Foreign-key relationships, ownership indexes, state constraints, score bounds, and idempotency-key storage.
- Shared request/response contracts in `shared/contracts.ts`.
- Strict Worker TypeScript configuration.
- Automated security and validation tests in `worker/tests/security.test.ts`.
- Wrangler configuration in `worker/wrangler.toml`.

## Local prerequisites

1. Node.js 22 or newer.
2. Install dependencies:

   ```bash
   npm ci
   ```

3. Wrangler authentication is not required for local development. Remote D1 creation and deployment require the project owner to authenticate Wrangler with the correct Cloudflare account.

## Local D1 migration

Apply the versioned migration to a local D1 database:

```bash
npm run worker:migrate:local
```

Start the Worker locally:

```bash
npm run worker:dev
```

The local health endpoint is normally:

```text
http://localhost:8787/health
```

Create a guest session:

```bash
curl -i -X POST http://localhost:8787/api/auth/guest \\
  -H 'Content-Type: application/json' \\
  -d '{"displayName":"Demo Learner"}'
```

The response sets an `HttpOnly`, `Secure`, `SameSite=Lax` cookie. Use that cookie for the session endpoint:

```bash
curl -i http://localhost:8787/api/auth/session \\
  -H 'Cookie: sq_demo_session=<cookie-value>'
```

## D1 setup and deployment prerequisites

The repository does not contain Cloudflare account credentials or a D1 database ID. The project owner must:

1. Log in to the intended Cloudflare account with Wrangler.
2. Create a D1 database named `semester-quest`, or reuse an approved existing database.
3. Replace `REPLACE_WITH_D1_DATABASE_ID` in `worker/wrangler.toml` with the real database ID.
4. Set the production frontend origin as an environment variable or Wrangler variable.
5. Apply the remote migration only after verifying the target account and database:

   ```bash
   npm run worker:migrate:remote
   ```

6. Deploy the Worker with Wrangler after reviewing the environment configuration.

No Cloudflare deployment is claimed by this phase.

## Session and ownership model

The browser receives an opaque demo-session token in an `HttpOnly` cookie. The Worker stores only a SHA-256 token hash in D1 and resolves the current user from that server-side record. Browser requests do not supply an authoritative user ID.

All future student-owned records must be queried through the authenticated principal. Foreign keys and per-user indexes are present in the initial schema. Future mutating endpoints must use the `Idempotency-Key` header and persist submissions before calling Gemini.

## Error and recovery boundary

The Worker returns structured errors containing:

- A stable error code.
- A safe user-facing message.
- A request ID for support diagnostics.

The foundation does not silently fall back to mock AI behavior. Gemini failure handling will be added only when the real tutoring endpoint is implemented.

## Tests

Run the Worker typecheck and security tests:

```bash
npm run worker:typecheck
npm run worker:test
```

Run the existing frontend checks as well:

```bash
npm run typecheck
npm run build
```

## Deliberate non-goals for Phase 1

- No PDF upload or extraction.
- No Gemini API calls.
- No R2 file operations.
- No frontend integration.
- No learning-session endpoints.
- No change to the existing 3D world or visual design.
