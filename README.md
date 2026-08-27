# MemoFlow — Inter-Office Memo Management System

A multi-tenant web application for managing internal organizational memos through
sequential review and approval workflows.

**Student:** Sunbeam Hasan Shrabon
**Course:** CSE226 — Foundations of Vibe Coding
**Institution:** North South University, Department of Electrical and Computer Engineering
**Semester:** Summer 2026

---

## What it does

Multiple independent organizations share one deployment while their users, departments,
memos, files, workflows and audit records stay completely isolated from one another.

Inside an organization, a user writes a memo, defines an ordered sequence of people it
must pass through, and submits it. The memo moves to each participant in turn. Only the
participant whose turn it is can approve, reject, request changes, or complete a review.
Every decision, comment, revision and file is recorded permanently.

---

## Submission links

| Item | Link |
| --- | --- |
| Live system | **<https://memoflow-eta.vercel.app>** |
| Source code ZIP | <https://drive.google.com/file/d/1s5fP-rxA_1xgCWwL3vITHPOEwt1xfkBe/view?usp=sharing> |
| AI prompt/response history | <https://drive.google.com/file/d/1caeLNVgUCjI5CVPEoaAMTTuaUysPXtoZ/view?usp=sharing> |

## Demonstration accounts

The seeded database contains two organizations. **Every account uses the password
`Passw0rd!2026`.**

### North South University (identifier `NSU`)

| Email | Name | Role | Why this account is interesting |
| --- | --- | --- | --- |
| `admin@nsu.demo` | Rashida Karim | Organization administrator | Full admin area; has an inbox item and holds a delegation from the Director |
| `tanvir@nsu.demo` | Tanvir Ahmed | Regular user | Author of most memos; has an editable draft |
| `nusrat@nsu.demo` | Nusrat Jahan | Regular user | Department Head; has approved and rejected memos |
| `imran@nsu.demo` | Imran Hossain | Regular user | Finance Manager; a memo is waiting on him right now |
| `sadia@nsu.demo` | Sadia Rahman | Regular user | Director; has delegated her approvals to the Registrar |
| `faisal@nsu.demo` | Faisal Alam | Regular user | Procurement Officer; demonstrates a review-only step |
| `mehjabin@nsu.demo` | Mehjabin Chowdhury | Regular user | HR Manager; has a change request to address |

### Acme Logistics Limited (identifier `ACME`)

| Email | Name | Role |
| --- | --- | --- |
| `admin@acme.demo` | Daniel Okafor | Organization administrator |
| `priya@acme.demo` | Priya Nair | Regular user |

Acme exists to demonstrate tenant isolation. Signing in as an Acme user and opening any
North South University memo URL returns a 404 — as do its attachment and PDF endpoints —
and NSU memos never appear in Acme's search results.

You can also register a brand new organization from the sign-in page.

---

## Technology

| Layer | Choice |
| --- | --- |
| Language | TypeScript |
| Framework | Next.js 16 (App Router), React 19 |
| Server logic | React Server Components and Server Actions |
| Styling | Tailwind CSS v4 |
| Database | PostgreSQL (Neon serverless) |
| ORM | Prisma 7 with the `@prisma/adapter-pg` driver adapter |
| Authentication | Custom session cookies, scrypt password hashing (`node:crypto`) |
| Validation | Zod |
| PDF export | pdf-lib |
| File storage | PostgreSQL `bytea`, served through an authorised route |
| Hosting | Vercel |

There are no third-party authentication, storage or email services, so the application
runs from nothing more than a Postgres connection string.

---

## Requirements

- **Node.js 20 or newer** (developed on Node 26)
- **npm 10 or newer**
- **A PostgreSQL 14+ database.** Any Postgres works; the deployment uses Neon's free tier.

---

## Installation

### 1. Install dependencies

```bash
npm install
```

This also runs `prisma generate`, which writes the typed client into `lib/generated/prisma`.

### 2. Configure environment variables

```bash
cp .env.example .env
```

Then edit `.env`:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Pooled Postgres connection used by the running application |
| `DIRECT_URL` | yes | Direct, non-pooled connection used only by `prisma migrate` |
| `SESSION_COOKIE_NAME` | no | Session cookie name (default `memo_session`) |
| `SESSION_TTL_HOURS` | no | Session lifetime in hours (default `12`) |
| `MAX_UPLOAD_BYTES` | no | Attachment size cap (default `4194304`, i.e. 4 MB) |
| `APP_URL` | no | Public base URL, used to build password-reset links |

`DIRECT_URL` is the same connection string as `DATABASE_URL` with `-pooler` removed
from the hostname. Prisma Migrate needs advisory locks that a transaction-mode
connection pooler cannot hold, which is why the two are separate.

If you are using a plain local Postgres with no pooler, set both to the same value:

```
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/memoflow"
DIRECT_URL="postgresql://postgres:postgres@localhost:5432/memoflow"
```

### 3. Create the database schema

```bash
npm run db:migrate
```

This applies the migrations in `prisma/migrations` to the database. To create a new
migration while changing the schema, use `npm run db:migrate:dev` instead.

### 4. Load the demonstration data

```bash
npm run db:seed
```

This creates both organizations, nine users, seven memos covering every workflow state,
comments, an attachment, notifications, a delegation and audit records. It prints the
demonstration credentials when it finishes.

The seed script deletes and recreates the `NSU` and `ACME` organizations each time it
runs, so it is safe to re-run. It does not touch any other organization.

### 5. Start the application

```bash
npm run dev
```

Open <http://localhost:3000>.

### 6. Build for production

```bash
npm run build
npm start
```

---

## Available scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Generates the Prisma client, then builds for production |
| `npm start` | Serves the production build |
| `npm run db:migrate` | Applies pending migrations (use in production) |
| `npm run db:migrate:dev` | Creates and applies a new migration (use in development) |
| `npm run db:seed` | Loads the demonstration data |
| `npm run db:studio` | Opens Prisma Studio to browse the database |
| `npm run typecheck` | Runs the TypeScript compiler with no emit |
| `npm run lint` | Runs ESLint |

---

## Deploying

The application deploys to Vercel with no extra configuration.

1. Push the repository to GitHub.
2. Import it at [vercel.com/new](https://vercel.com/new).
3. Add `DATABASE_URL`, `DIRECT_URL` and `APP_URL` as environment variables.
4. Deploy. The build command already runs `prisma generate`.
5. Apply migrations against the production database once:
   ```bash
   npm run db:migrate
   ```
6. Optionally seed the demonstration data:
   ```bash
   npm run db:seed
   ```

Attachments are limited to 4 MB because Vercel caps serverless request bodies at 4.5 MB.

---

## Project layout

```
app/
  (auth)/            Sign-in, organization registration, password reset
  (app)/             Everything behind authentication
    dashboard/       Personal and organization-level overview
    inbox/           Memos awaiting the signed-in user
    memos/           Create, edit, view, version history, workflow actions
    completed/       Finished workflows
    search/          Cross-memo search within the user's authorisation
    notifications/   In-application notification centre
    delegations/     Delegating authority to a colleague
    profile/         Profile and password
    admin/           Organization, users, departments, categories,
                     workflow templates, reports, audit log
  api/
    attachments/[id]     Authorised file download
    memos/[id]/pdf       PDF export
    org-logo/[id]        Organization logo
    logout               Sign-out (POST only)

lib/
  db.ts            Prisma client with the node-postgres driver adapter
  session.ts       Opaque server-side sessions, hashed cookie tokens
  auth.ts          requireUser / requireOrgAdmin guards
  tenant.ts        Tenant isolation and memo authorisation
  workflow.ts      The sequential workflow engine
  delegation.ts    Acting on another user's behalf
  markdown.ts      Escape-first Markdown renderer
  pdf.ts           Memo PDF generation
  audit.ts         Append-only audit logging
  notifications.ts In-application notifications
  validation.ts    Zod schemas for every form
  filters.ts       Query-parameter parsing for lists and search
  queries.ts       Shared read queries
  format.ts        Labels, dates and sizes

prisma/
  schema.prisma    Data model
  migrations/      Versioned SQL migrations
  seed.ts          Demonstration data

components/        Shared UI
```

---

## Security notes

- Passwords are hashed with **scrypt** (N=16384, r=8, p=1) and compared in constant time.
- Sessions are opaque random tokens; only their SHA-256 is stored, so a database dump
  cannot be replayed as a login. Logout, password change and deactivation revoke access
  immediately.
- Cookies are `httpOnly`, `sameSite=lax`, and `secure` in production.
- **Every** protected operation is authorised on the server. Hidden UI is never the
  control.
- Tenant isolation is structural: memos are only ever reached through
  `lib/tenant.ts`, which injects the organization id from the session. The organization
  id is never accepted from the client.
- Attachments live in the database and are served only through an authorised route, so
  no URL serves bytes without a permission check. Guessing an id returns the same 404 as
  a file that does not exist.
- Memo bodies are rendered by an escape-first Markdown renderer, so stored XSS is
  prevented by construction rather than by an allowlist. Link targets are checked
  against a protocol allowlist.
- All database access goes through Prisma's parameterised queries.
- Error messages returned to the browser never carry internal detail.

Full detail is in `DOCUMENTATION.md`.

---

## Known limitations

See the "Known limitations" section of `DOCUMENTATION.md`.
