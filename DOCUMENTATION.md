# Project Documentation

## Inter-Office Memo Management System ("MemoFlow")

**Student:** Sunbeam Hasan Shrabon
**Course:** CSE226 — Foundations of Vibe Coding
**Department:** Electrical and Computer Engineering
**Institution:** North South University
**Semester:** Summer 2026

---

## 26.10 Deployment information

| Item | Link |
| --- | --- |
| **Live system** | **<https://memoflow-eta.vercel.app>** |
| **Source code ZIP** | <https://drive.google.com/file/d/1s5fP-rxA_1xgCWwL3vITHPOEwt1xfkBe/view?usp=sharing> |
| **AI prompt/response history** | <https://drive.google.com/file/d/1caeLNVgUCjI5CVPEoaAMTTuaUysPXtoZ/view?usp=sharing> |

The live system is deployed on Vercel over HTTPS and is publicly reachable with no
sign-in wall in front of it. Sign in with any demonstration account below.

**Installation instructions:** `README.md` in the source archive, section "Installation".
An evaluator can go from a fresh clone to a running, seeded application with four
commands: `npm install`, `cp .env.example .env` (then fill in two connection strings),
`npm run db:migrate`, `npm run db:seed`.

### Demonstration credentials

All accounts use the password **`Passw0rd!2026`**.

**North South University** (tenant `NSU`)

| Email | Role | Why it is useful for evaluation |
| --- | --- | --- |
| `admin@nsu.demo` | Organization administrator | Admin area, reports, audit log; also holds a delegation and has an inbox item |
| `imran@nsu.demo` | Regular user | A memo is sitting at his step right now — best account for demonstrating an approval |
| `tanvir@nsu.demo` | Regular user | Author of most memos; has an editable draft |
| `mehjabin@nsu.demo` | Regular user | Has a change request to revise and resubmit |
| `nusrat@nsu.demo`, `sadia@nsu.demo`, `faisal@nsu.demo` | Regular users | Other participants in the seeded chains |

**Acme Logistics Limited** (tenant `ACME`)

| Email | Role |
| --- | --- |
| `admin@acme.demo` | Organization administrator |
| `priya@acme.demo` | Regular user |

Acme exists to demonstrate tenant isolation (section 28.14 of the specification).

### 27.1 AI prompt and response history

**AI Prompt/Response History URL:** <https://drive.google.com/file/d/1caeLNVgUCjI5CVPEoaAMTTuaUysPXtoZ/view?usp=sharing>

The linked file is a single self-contained HTML document holding the complete, ordered
interaction with Claude Code: every prompt, every reply, every tool call and its result,
including the failed commands, type errors and corrections. It is not a summary. Both
links above are shared publicly and were verified to download without a Google sign-in.

No production secrets appear in this document, in the source archive, or in the AI
history export. Credentials in the interaction history were replaced in place with
visible `[REDACTED: …]` markers, so the surrounding exchange is preserved and each
removal is obvious.

---

## 26.1 System overview

MemoFlow is a multi-tenant web application for managing internal organizational
communications. Several independent organizations share one deployment while their
users, departments, memos, files, workflows and audit records remain completely
separated.

Within an organization, a user drafts a memo, defines an ordered sequence of colleagues
it must pass through, and submits it. The memo advances to each participant in turn.
Only the participant whose turn it currently is may act, and their options are to
approve, reject, request changes, or — for review-only positions — complete their
review. Rejections and change requests must carry a written reason.

A rejection ends the workflow. A change request returns the memo to its author, who
revises it, creating a new version, and resubmits. Every decision, comment, revision and
attachment is kept permanently and shown on a chronological timeline.

Around that core the system provides: an inbox of work awaiting the user, a personal
memo list, completed workflows, search with filters, in-application notifications,
delegation of authority for absences, PDF export of any memo, and an administration area
covering organization details, users, departments, memo categories, reusable workflow
templates, statistical reports and an append-only audit log.

---

## 26.2 Requirements implemented

Every numbered requirement in the specification is implemented. The table maps each one
to where it lives.

| § | Requirement | Status | Where |
| --- | --- | --- | --- |
| 2.1 | Multi-tenant organizations, strict isolation | Implemented | `lib/tenant.ts`, `organizationId` on every tenant table |
| 2.1 | Org name, identifier, logo, contact, departments, users, config | Implemented | `app/(app)/admin/`, `Organization` model |
| 2.1 | Admin: departments, users, activate/deactivate, assign, roles, org info | Implemented | `app/(app)/admin/actions.ts` |
| 2.2 | Log in, log out, change password, reset password, profile | Implemented | `app/(auth)/`, `app/(app)/profile/` |
| 2.2 | Profile: name, email, designation, department, role, status | Implemented | `app/(app)/profile/page.tsx` |
| 2.2 | Secure sessions, protected resources | Implemented | `lib/session.ts`, `lib/auth.ts` |
| 2.3 | Organization administrator role and powers | Implemented | `requireOrgAdmin`, `app/(app)/admin/` |
| 2.3 | Regular user role and powers | Implemented | `app/(app)/memos/` |
| 2.3 | Server-side authorization; hidden UI is not sufficient | Implemented | Every action calls `requireUserStrict` / `requireOrgAdminStrict` |
| 3.1 | Memo fields incl. auto-generated reference number | Implemented | `Memo` model, `allocateMemoNumber` |
| 3.1 | Rich-text body | Implemented | `lib/markdown.ts`, `components/memo-editor.tsx` |
| 3.1 | Priorities: Normal, High, Urgent | Implemented | `Priority` enum |
| 3.1 | Organization-defined categories | Implemented | `app/(app)/admin/categories/` |
| 3.2 | Drafts: create, edit, delete, submit; not in workflow until submitted | Implemented | `app/(app)/memos/actions.ts` |
| 4 | Author defines an ordered participant sequence | Implemented | `components/workflow-builder.tsx` |
| 4 | Workflow proceeds sequentially | Implemented | `lib/workflow.ts` |
| 4.1 | Approve, Reject, Comment, Request Changes, Complete Review | Implemented | `actOnMemo` |
| 4.1 | Actions recorded permanently with user, action, time, comment | Implemented | `WorkflowStep`, `Comment`, `AuditLog` |
| 4.1 | Rejection requires a reason; change request requires a comment | Implemented | `actOnMemo` guard clauses |
| 4.2 | Out-of-turn action prevented | Implemented | `resolveActingAuthority` + `status === "ACTIVE"` check in transaction |
| 4.2 | Completed / current / future steps and responsible user shown | Implemented | `components/workflow-sequence.tsx` |
| 4.3 | Final approval marks Approved, records approver and time | Implemented | `actOnMemo` |
| 4.3 | Completed memo read-only to ordinary users | Implemented | `isTerminal`, `isEditable` |
| 4.4 | Reject terminates; Request Changes returns to author | Implemented | `actOnMemo` |
| 4.4 | Previous submissions and decisions preserved | Implemented | `MemoVersion`, `Comment`, `AuditLog` |
| 5 | Eight statuses | Implemented | `MemoStatus` enum |
| 6.1 | Inbox with all listed columns, filter and sort | Implemented | `app/(app)/inbox/` |
| 6.2 | Sent / My Memos with listed columns | Implemented | `app/(app)/memos/page.tsx` |
| 6.3 | Completed memos | Implemented | `app/(app)/completed/` |
| 7 | Memo detail page with all listed content | Implemented | `app/(app)/memos/[id]/page.tsx` |
| 7 | Chronological timeline with user, action, time, comment | Implemented | `components/memo-timeline.tsx` |
| 8 | Comments with author, text, time, shown chronologically | Implemented | `components/comment-thread.tsx` |
| 8 | Historical comments not silently editable | Implemented | No update/delete path exists for `Comment` |
| 8 | General / approval / rejection / change-request distinguished | Implemented | `CommentType`, colour-coded |
| 9 | Upload, download, name, size, uploader, timestamp | Implemented | `Attachment`, `app/api/attachments/[id]` |
| 9 | Size and type restrictions | Implemented | 4 MB cap, MIME + extension allowlist |
| 9 | Attachment permissions follow the memo; no URL guessing | Implemented | Download route joins through `visibleMemoWhere` |
| 10 | Notifications for all eight listed events | Implemented | `lib/notifications.ts` |
| 10 | In-application notification interface, unread state | Implemented | `app/(app)/notifications/`, sidebar badge |
| 11 | Search by number, subject, body, author, department, category, status, priority, date range | Implemented | `app/(app)/search/`, `lib/filters.ts` |
| 11 | Results respect authorization and tenant boundaries | Implemented | `visibleMemoWhere` applied before any filter |
| 12 | User dashboard with all listed panels | Implemented | `app/(app)/dashboard/` |
| 12 | Administrator dashboard additions | Implemented | `loadAdminStats` |
| 13 | Departments: name, description, status; create, rename, deactivate, assign | Implemented | `app/(app)/admin/departments/` |
| 13 | Deactivation does not delete history | Implemented | `isActive` flag only; memos untouched |
| 14 | Memo categories: name, description, active status | Implemented | `app/(app)/admin/categories/` |
| 15 | Reusable workflow templates with ordered positions | Implemented | `WorkflowTemplate`, `app/(app)/admin/templates/` |
| 15 | Author selects a template and assigns users; custom workflows allowed | Implemented | `components/workflow-builder.tsx` |
| 16 | Delegation with delegator, delegate, dates, reason, status | Implemented | `Delegation`, `app/(app)/delegations/` |
| 16 | Delegate actions identify both people | Implemented | `WorkflowStep.actedById`, `Comment.onBehalfOfId` |
| 17 | Versioning on return for changes | Implemented | `MemoVersion`, `app/(app)/memos/[id]/versions/` |
| 17 | Submitted versions never silently overwritten | Implemented | `updateMemoAction` bumps the version once submitted |
| 18 | Audit log of all listed events, with all listed fields | Implemented | `lib/audit.ts`, `app/(app)/admin/audit/` |
| 18 | Not editable by ordinary users | Implemented | Admin-only read; no write path exposed |
| 19 | Reports: by status, department, category, urgent, average completion time, pending, rejected, change requests | Implemented | `app/(app)/admin/reports/` |
| 19 | Filtering by date range, department, category, status | Implemented | `lib/filters.ts` |
| 20 | PDF export with all listed content and clear status | Implemented | `lib/pdf.ts`, `app/api/memos/[id]/pdf` |
| 21 | All fifteen security requirements | Implemented | See section 26.7 |
| 22 | All eleven listed interface screens, responsive | Implemented | `app/` |
| 23 | Deployed and publicly reachable over HTTPS | Implemented | Vercel |
| 24–25 | Source archive with migrations, seed, env template, instructions | Implemented | `README.md` |
| 28 | All fourteen demonstration steps | Implemented | See section 26.11 |

---

## 26.3 Technology stack

| Concern | Choice | Why |
| --- | --- | --- |
| Language | TypeScript 5.9 | Static types across the client/server boundary catch mismatches at build time |
| Frontend framework | React 19 with Next.js 16 App Router | Server Components let authorization run on the server for every render |
| Backend | Next.js Server Actions and Route Handlers | One codebase, one deployment; no separate API to keep in sync |
| Styling | Tailwind CSS v4 | Fast iteration; the design tokens live in `app/globals.css` |
| Database | PostgreSQL 17 (Neon serverless) | Relational integrity matters for ordered workflow steps; Neon's free tier is enough |
| ORM | Prisma 7 with `@prisma/adapter-pg` | Typed queries, versioned migrations, parameterised SQL. Prisma 7's query compiler needs no engine binary, which keeps serverless cold starts short |
| Authentication | Custom, built on `node:crypto` | No third-party dependency; opaque server-side sessions with scrypt password hashing |
| Validation | Zod 4 | One schema per form, enforced server-side |
| PDF generation | pdf-lib | Pure JavaScript; works on serverless with no headless browser and no font assets |
| File storage | PostgreSQL `bytea` | Keeps the deployment self-contained and forces every download through an authorization check |
| Hosting | Vercel | First-class Next.js support, HTTPS by default, deploys from git |
| AI coding tool | Claude Code (Claude Opus 5) | See section 26.8 |

**External services:** none beyond the Postgres database. There is no mail provider, no
object storage and no third-party identity provider, so the whole system runs from a
single connection string.

---

## 26.4 System architecture

```mermaid
flowchart TB
    Browser["<b>Browser</b><br/>React 19 client components"]

    subgraph Entry["Next.js 16 on Vercel · HTTPS"]
        direction LR
        RSC["Server Components<br/><i>every page renders server-side</i>"]
        Actions["Server Actions<br/><i>all mutations</i>"]
        Routes["Route Handlers<br/><i>attachments · PDF · logo</i>"]
        RSC ~~~ Actions ~~~ Routes
    end

    subgraph Guards["Authorization — every request passes through"]
        direction LR
        Session["lib/session.ts<br/>cookie → session → user"]
        Auth["lib/auth.ts<br/>requireUser / requireOrgAdmin"]
        Tenant["lib/tenant.ts<br/>injects organizationId"]
        Session --> Auth --> Tenant
    end

    subgraph Domain["Domain logic"]
        direction LR
        Workflow["lib/workflow.ts<br/><i>sequential engine</i>"]
        Delegation["lib/delegation.ts"]
        Markdown["lib/markdown.ts<br/><i>escape-first</i>"]
        Support["lib/pdf.ts · lib/audit.ts<br/>lib/notifications.ts"]
        Workflow ~~~ Delegation ~~~ Markdown ~~~ Support
    end

    Prisma["<b>Prisma 7</b> — node-postgres driver adapter"]
    DB[("PostgreSQL · Neon<br/>tenant data · sessions<br/>attachment bytes · audit log")]

    Browser -->|"httpOnly session cookie"| Entry
    Entry --> Guards
    Guards --> Domain
    Guards --> Prisma
    Domain --> Prisma
    Prisma -->|"pooled, parameterised SQL"| DB

    classDef guard fill:#eef2ff,stroke:#4f46e5,stroke-width:1.5px
    classDef store fill:#f6f7f9,stroke:#4c5567,stroke-width:1.5px
    class Session,Auth,Tenant guard
    class Prisma,DB store
```

### Request path

Every request carries an `httpOnly` session cookie. `lib/session.ts` hashes the cookie
token, looks up the session row, and loads the user together with their organization. If
the session is missing, expired, or the user or organization has been deactivated, the
caller is treated as anonymous.

`lib/auth.ts` then decides whether the caller may proceed: pages redirect anonymous
visitors to `/login`, while server actions and route handlers throw so they can return
an error rather than an HTML redirect.

`lib/tenant.ts` is where tenant isolation is enforced. It builds the `where` clause that
defines which memos the caller may see and injects the organization id from the session.
No code path reaches a memo without going through it.

Only after those three layers does domain logic run, and only then does anything touch
the database, always through Prisma's parameterised queries.

---

## 26.5 Database design

### Entities and relationships

The model is shown as two diagrams rather than one. A single chart covering all
fourteen tables has to be scaled down so far that the labels stop being readable in
print, and the two halves are genuinely separate concerns: the tenant and its people,
then the memo and its workflow.

**Tenant structure — the organization, its people and its configuration**

```mermaid
erDiagram
    Organization ||--o{ Department : "has"
    Organization ||--o{ User : "has"
    Organization ||--o{ MemoCategory : "defines"
    Organization ||--o{ WorkflowTemplate : "defines"
    Organization ||--o{ AuditLog : "records"
    WorkflowTemplate ||--o{ WorkflowTemplateStep : "orders"
    Department ||--o{ User : "contains"
    User ||--o{ Session : "signs in with"
    User ||--o{ PasswordResetToken : "requests"
    User ||--o{ Notification : "receives"
    User ||--o{ Delegation : "delegates"
```

**Memo structure — the document, its workflow and its history**

```mermaid
erDiagram
    Organization ||--o{ Memo : "owns"
    User ||--o{ Memo : "authors"
    Department ||--o{ Memo : "categorises"
    MemoCategory ||--o{ Memo : "classifies"
    Memo ||--o{ WorkflowStep : "routes through"
    Memo ||--o{ MemoVersion : "is revised into"
    Memo ||--o{ Comment : "accumulates"
    Memo ||--o{ Attachment : "carries"
    User ||--o{ WorkflowStep : "is assigned"
    User ||--o{ Comment : "writes"
    User ||--o{ Attachment : "uploads"
    WorkflowStep ||--o{ Comment : "may carry"
```

Every table on the left of an `Organization` relationship carries an `organizationId`
column. That is what makes the tenant filter described below structural rather than a
convention.

### Key tables

| Table | Purpose | Notable columns |
| --- | --- | --- |
| `Organization` | A tenant | `slug` (memo-number prefix), `memoSequence` (per-tenant counter), `logoData` |
| `User` | A person | `email` (globally unique), `passwordHash`, `role`, `isActive` |
| `Session` | A live sign-in | `tokenHash` (SHA-256 of the cookie value), `expiresAt` |
| `Memo` | The document | `memoNumber`, `status`, `currentPosition`, `versionNumber`, `submissionCount` |
| `WorkflowStep` | One position in the chain | `position`, `assigneeId`, `stepType`, `status`, `comment`, `actedById` |
| `MemoVersion` | A content snapshot | `versionNumber`, `submissionNumber` |
| `Comment` | Discussion and decision notes | `type`, `stepId`, `onBehalfOfId` |
| `Attachment` | A file | `data` (`bytea`), `mimeType`, `size` |
| `AuditLog` | Append-only event record | `eventType`, `entityType`, `entityId`, `ipAddress` |
| `Delegation` | Temporary authority transfer | `delegatorId`, `delegateId`, `startDate`, `endDate` |

### How multi-tenancy is implemented

The system uses a **shared database with a tenant discriminator column**, not a database
or schema per tenant. That choice keeps migrations and deployment simple at this scale,
at the cost of requiring discipline in the query layer — so the design makes that
discipline structural rather than a matter of remembering.

Four things enforce it:

1. **Every tenant-scoped table carries `organizationId`**, with a foreign key to
   `Organization` and `onDelete: Cascade`. There is no tenant data anywhere without an
   owning organization.

2. **The organization id always comes from the server-side session, never from the
   client.** No form field, URL parameter or request body can influence which tenant a
   query runs against. An attacker who changes an id in a URL is still confined to their
   own organization, because the organization term is added server-side after the id is
   read.

3. **Memos are reachable only through `lib/tenant.ts`.** `visibleMemoWhere(user)` returns
   a `where` clause that always includes `organizationId`, and `getAccessibleMemo` is the
   single function every memo page, attachment download, PDF export and workflow action
   uses. Omitting the tenant filter would require deliberately bypassing that module
   rather than merely forgetting a clause.

4. **Cross-tenant references are validated before use.** When a form supplies a user,
   department or category id — for example when building a workflow — `assertSameOrgUser`,
   `assertSameOrgDepartment` and `assertSameOrgCategory` confirm the referenced row
   belongs to the caller's organization before anything is written.

Composite indexes lead with `organizationId` (`@@index([organizationId, status])` and so
on) so the tenant filter is also the fastest way to reach a row, not an afterthought
applied after a full scan.

Memo numbers are allocated from a counter on the organization row, incremented inside the
same transaction that creates the memo. Two people creating a memo at once therefore
cannot receive the same reference number, and each tenant's numbering is independent:
`NSU-2026-0001` and `ACME-2026-0001` coexist.

**Verified behaviour.** Signed in as `admin@acme.demo`, requesting an NSU memo page, its
attachment and its PDF endpoint all return `404`, and an NSU keyword returns no search
results. The 404 is deliberately identical to the response for a memo that does not
exist, so the system never reveals which ids are real.

---

## 26.6 Workflow design

### Representation

A workflow is an ordered list of `WorkflowStep` rows belonging to one memo, plus a
`currentPosition` pointer on the memo itself. Each step records who is responsible
(`assigneeId`), what is being asked of them (`stepType`: `APPROVAL` or `REVIEW`), and
what they did (`status`, `comment`, `actedAt`).

Exactly one step is `ACTIVE` at any time. Steps ahead of it are `PENDING`; steps behind
it hold the decision that was taken. `@@unique([memoId, position])` prevents two steps
occupying the same position.

### State machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT: author creates
    DRAFT --> PENDING_APPROVAL: submit (first step is an approval)
    DRAFT --> PENDING_REVIEW: submit (first step is a review)

    PENDING_REVIEW --> PENDING_APPROVAL: review completed, next step approves
    PENDING_APPROVAL --> PENDING_REVIEW: approved, next step reviews

    PENDING_APPROVAL --> APPROVED: final participant approves
    PENDING_REVIEW --> APPROVED: final participant completes review

    PENDING_APPROVAL --> REJECTED: reject (reason required)
    PENDING_APPROVAL --> CHANGES_REQUESTED: request changes (comment required)
    PENDING_REVIEW --> CHANGES_REQUESTED: request changes (comment required)

    CHANGES_REQUESTED --> PENDING_APPROVAL: author revises and resubmits
    CHANGES_REQUESTED --> PENDING_REVIEW: author revises and resubmits

    PENDING_APPROVAL --> CANCELLED: author or admin cancels
    PENDING_REVIEW --> CANCELLED: author or admin cancels

    APPROVED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
```

A memo also stays in the same state when it advances between two steps of the same
kind — one approval followed by another, or one review followed by another. Those
self-transitions are left off the diagram to keep it readable; the memo's
`currentPosition` moves on while its status is unchanged.

### How sequence is enforced

The specification's key constraint is that user C must not act while the memo still
awaits user B. Three things guarantee it, all inside one database transaction:

1. The memo's `currentPosition` identifies the only step that can be acted on.
2. That step's own `status` must be `ACTIVE`.
3. The caller must be that step's assignee, or hold an active delegation from them.

Because the "whose turn is it" read and the "record the decision" write happen in the
same transaction, two participants pressing Approve simultaneously cannot both succeed —
the second sees the step already resolved and is rejected.

The user interface only offers action controls to the participant whose turn it is, but
that is a convenience. The check above runs regardless of what the browser sends.

### Actions

| Action | Allowed on | Comment | Effect |
| --- | --- | --- | --- |
| Approve | `APPROVAL` step | Optional | Advance, or complete if last |
| Complete review | `REVIEW` step | Optional | Advance, or complete if last |
| Request changes | Either | **Required** | Return to the author; remaining steps marked not reached |
| Reject | `APPROVAL` step | **Required** | Terminate; memo becomes `REJECTED` |
| Comment | Any participant, any time while open | Required | Adds to the thread without changing state |

### Resubmission

When the author revises a memo after a change request and resubmits, **the workflow
restarts at the first participant.**

This is a deliberate decision. The earlier approvals were given for a document that has
since changed, so they no longer describe what is under review; letting the memo resume
mid-chain would record approvals for text those approvers never saw. Every prior decision
remains permanently visible in the comment thread, the audit log and the timeline, and
the superseded content is preserved as its own `MemoVersion`, so nothing is lost by
restarting.

### Delegation

A delegate may act on a step assigned to their delegator while the delegation is active
and within its date window. The step then records `assigneeId` (who was responsible) and
`actedById` (who actually acted), and the interface shows both — "Rashida Karim on behalf
of Sadia Rahman". Delegated items also appear in the delegate's inbox.

---

## 26.7 Security

Addressing each of the fifteen requirements in section 21 of the specification.

### 1–2. Authentication and server-side authorization

Every page in the `(app)` route group calls `requireUser()`; every administration page
additionally passes through `requireOrgAdmin()`; every server action begins with
`requireUserStrict()` or `requireOrgAdminStrict()`; every route handler resolves the
session before doing anything else.

Authorization is never expressed only in the UI. Hiding the Approve button is a
convenience — the same request sent by hand is rejected by `actOnMemo`. **Verified:** a
regular user requesting `/admin/users` is redirected to the dashboard; an anonymous
request to `/api/attachments/<id>` returns `401`.

### 3–5. Tenant isolation and memo access

Covered in detail in section 26.5. In short: the organization id comes from the session,
every tenant table carries it, and memos are only reachable through `lib/tenant.ts`.

Memo visibility within an organization is narrower still. Administrators see all memos in
their organization; everyone else sees only memos they authored, memos they are a
workflow participant on, and memos belonging to someone who has delegated to them.

### 6. Unauthorized workflow actions

Described in section 26.6. The turn check reads and writes inside one transaction.

### 7. Password storage

Passwords are hashed with **scrypt** (N=16384, r=8, p=1, 64-byte key, 16-byte random
salt per password) from Node's standard library. The cost parameters are stored alongside
the hash so they can be raised later without invalidating existing passwords. Comparison
uses `timingSafeEqual`.

scrypt was chosen over bcrypt or Argon2 because it is memory-hard, is in the standard
library — so there is no native module to build or keep patched — and is a legitimate
modern password hashing function. Plaintext passwords are never stored or logged.

A password policy is enforced at registration, invitation, change and reset: at least
eight characters with upper case, lower case and a digit.

### 8. Session and credential protection

Sessions are opaque 32-byte random tokens. Only their **SHA-256 is stored**, so a stolen
database dump cannot be replayed as a login. Because sessions are server-side rather than
self-contained tokens, sign-out, password change and deactivation revoke access
immediately.

Cookies are `httpOnly` (unreachable from JavaScript, so XSS cannot steal one),
`sameSite=lax` (blocks cross-site form posts, the CSRF baseline), `secure` in production,
and expire with the session. Changing a password destroys every other session. Sign-out
is a `POST`-only route, so a stray `<img>` tag cannot sign a user out.

Login failures return one message — "Incorrect email or password" — for a wrong password,
an unknown address, a deactivated account and a deactivated organization alike, so the
form cannot be used to enumerate accounts. A miss also runs a dummy hash comparison so
response timing does not reveal whether the address exists.

### 9. Input validation

Every form is parsed through a Zod schema (`lib/validation.ts`) on the server before
anything reaches the database: required fields, length limits, email format, and enum
membership for statuses, priorities and roles. Query parameters used for filtering are
matched against known enum members rather than passed through, so a hand-edited query
string cannot smuggle anything into a query.

### 10. Common web vulnerabilities

- **Stored XSS:** memo bodies are user input shown to other users, so they are the main
  target. `lib/markdown.ts` escapes every HTML-significant character *first* and only
  then introduces its own tags. The safety property holds by construction rather than by
  keeping a sanitiser allowlist correct. Link targets are additionally checked against a
  protocol allowlist, so `javascript:` URLs cannot survive. Everywhere else, React
  escapes interpolated values automatically.
- **CSRF:** Next.js Server Actions verify the request origin, and the session cookie is
  `sameSite=lax`.
- **IDOR:** every id supplied by a client is scoped by organization — and for memos, by
  the visibility rule — before use. Deletions and updates use `deleteMany`/`updateMany`
  with the tenant in the `where` clause, so a foreign id simply affects zero rows.
- **Open redirect:** all redirects are to fixed internal paths.

### 11. Uploaded file validation

Attachments are capped at 4 MB and must pass **both** a MIME-type allowlist and a file
extension allowlist — the browser-supplied content type alone is attacker-controlled.
Path separators are stripped from filenames before storage. Organization logos are
limited to 1 MB and to four image types.

### 12. Attachment access control

Files are stored in the database, not on public object storage, so **no URL serves bytes
without passing through an authorization check.** The download route joins the attachment
to the set of memos the caller may see; an id belonging to another memo or another
organization returns the same `404` as one that does not exist. Downloads are sent with
`Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, so an uploaded
file can never be rendered as active content in the application's own origin. Every
download is written to the audit log.

### 13. Error messages

Server actions catch their own exceptions and return either a deliberate, safe message or
a generic "Something went wrong. Please try again." Internal details are logged
server-side only. A memo the caller may not see produces the same 404 as one that does
not exist.

### 14. HTTPS

Vercel serves the deployment over HTTPS with automatic certificates and HSTS. Session
cookies carry the `secure` flag in production, so they are never sent over plain HTTP.

### 15. SQL injection

All database access goes through Prisma, which sends parameterised queries. No raw or
string-interpolated SQL is used anywhere in the codebase — including the search feature,
where the keyword is passed as a bound parameter to a case-insensitive `contains`.

---

## 26.8 Vibe-coding process

### Tool used

**Claude Code** (Anthropic), running Claude Opus 5, in the Claude Desktop application on
Windows 11. It was the only AI tool used. The interaction history is that of
Sunbeam Hasan Shrabon. The complete, unedited prompt and response
history is linked in section 26.10.

### How requirements were communicated

The published requirements specification was handed to the AI as a Markdown file rather
than paraphrased, so that nothing was lost in a summary and every clause could be
referenced directly during implementation. Before any code was written, four decisions
were settled explicitly — technology stack, hosting platform, whether the project was
solo, and the fact that roughly two days remained before the deadline — because those
constrain everything downstream.

From there the work followed the specification's own structure: data model first, then
the security and tenancy layer, then the workflow engine, then the screens that sit on
top of them, then administration, then documentation and deployment.

### How the generated code was evaluated

Generated code was not accepted because it looked plausible. Four checks ran repeatedly:

1. **`tsc --noEmit` after every group of files.** This caught real problems early — for
   example that `promisify(scrypt)` resolves to the three-argument overload and silently
   loses the cost parameters unless the signature is named explicitly.
2. **A full production build.** This caught a Tailwind v4 issue that type-checking could
   not: `@apply` cannot reference a class defined in `@layer components`, so the shared
   `btn` and `card` classes had to be declared as `@utility`.
3. **Driving the running application in a browser.** Sign-in, the dashboard, the inbox,
   the memo detail page, creating a memo, applying a workflow template and submitting it
   were all exercised against the real database.
4. **Querying the database directly** to confirm that what the screen showed matched what
   was actually stored — for instance verifying after an approval that the step status,
   the memo's `currentPosition`, the comment and the notification rows were all written.

### How errors were identified and corrected

The history contains the failures as well as the fixes. The substantive ones:

- **Prisma 7 moved connection URLs out of the schema.** `prisma migrate` refused the
  `url` and `directUrl` properties. Fixed by creating `prisma.config.ts` and pointing
  migrations at the direct, non-pooled connection — Neon's transaction-mode pooler cannot
  hold the advisory locks Migrate needs.
- **A version mismatch introduced by "latest".** Installing `prisma@latest` pulled a
  release candidate while `@prisma/client` stayed on stable. Both were pinned to 7.10.0.
- **A real behavioural bug found by testing, not by reading.** After approving a memo the
  database was correct but the page still showed the old workflow state. `revalidatePath`
  in a server action marks a route stale but does not re-render the page the user is
  already looking at when the action was dispatched through `useActionState`. Fixed with
  a `useRefreshOnSuccess` hook, applied to every interactive component. This is the
  clearest example of why running the application mattered: the code read correctly and
  type-checked, and was still wrong.
- **A `SubmitButton` prop-order bug.** A caller-supplied `disabled` was spread after
  `disabled={pending}`, so it could re-enable the button mid-submit. The two conditions
  are now combined.
- **A mislabelled dashboard statistic** spotted while reading the running page: "Submitted
  by you" was counting every visible memo in those statuses rather than the user's own.
  Replaced with a query scoped to the signed-in author.

### How the system was verified against the requirements

Rather than assuming, the security-critical claims were tested directly against the
running application:

| Claim | How it was checked | Result |
| --- | --- | --- |
| Tenant isolation | Signed in as an Acme user, requested an NSU memo page, its attachment and its PDF | `404`, `404`, `404` |
| Search respects tenancy | Searched an NSU keyword as an Acme user | No results, no leakage |
| Authentication required | Requested protected pages and API routes while signed out | Redirect to `/login`; `401` from API routes |
| Role enforcement | Requested `/admin/users` as a regular user | Redirected away |
| Workflow advances correctly | Approved as the current participant, then queried the database | Step approved with comment, memo advanced to the next participant |
| Submission builds the chain | Applied a template, assigned three users, submitted | Three ordered steps created, first `ACTIVE`, three notifications sent |
| PDF export | Requested the export endpoint | Valid `%PDF-1.7` document with the correct filename |
| Markdown safety | Included a link in a memo body | Rendered with `rel="noopener noreferrer nofollow"`; no raw HTML survives |

Section 26.2 maps every requirement in the specification to the code that implements it.

### Honest assessment

AI assistance made a system of this scope feasible in about two days, and it was
consistently good at translating a written requirement into a working implementation.
What it did not do reliably was notice when working code was nonetheless wrong. Every
defect listed above was found by building, running and testing — never by re-reading the
code. The judgement about what to verify, and the decision not to trust a screen that
merely looked right, remained the developer's responsibility throughout.

---

## 26.9 Known limitations

**Functionality not implemented**

1. **No email notifications.** Section 10 lists email as optional ("may additionally
   support"); notifications are in-application only. Adding SMTP would mean shipping
   credentials, which the submission rules forbid.
2. **Password reset is administrator-mediated.** Without a mail provider, a self-service
   reset that displayed its own token would let anyone take over any account. Instead the
   reset link is delivered to the organization's administrators through their in-app
   notifications, and they pass it to the user out of band. Administrators can also set a
   password directly. The requester is never shown the token, and the response is
   identical whether or not the address exists.

**Deliberate design decisions worth flagging**

3. **Email addresses are globally unique**, so one address cannot belong to two
   organizations. This keeps sign-in to a single step with no tenant selector. A
   production system serving consultants who work across organizations would need
   per-tenant addresses and an organization picker at login.
4. **Resubmission restarts the workflow** rather than resuming mid-chain, for the reason
   given in section 26.6. Prior decisions are preserved but earlier approvers must
   approve the revised text again.
5. **Attachments are stored in PostgreSQL**, capped at 4 MB. This keeps every download
   behind an authorization check and the deployment free of external services, but it
   would not scale to large files or high volume — that would want object storage with
   signed, short-lived URLs.
6. **The workflow is strictly linear.** There are no parallel approvals, conditional
   branches or escalation on timeout. The specification describes a sequential workflow
   and that is what is implemented.
7. **Version history stores full snapshots** rather than diffs, and the comparison screen
   shows versions side by side rather than highlighting changes.

**Technical constraints**

8. **List views cap at 200 rows.** Search and list screens are not paginated; only the
   audit log is. At demonstration scale this is invisible, but a large organization would
   need pagination throughout.
9. **No automated test suite.** Verification was manual and browser-driven, as recorded
   in section 26.8. Given the time available, effort went into building and manually
   exercising every requirement rather than into test infrastructure. The workflow engine
   and the tenant guards are the two places where automated tests would pay for
   themselves first.
10. **Free-tier cold starts.** The first request after a period of inactivity may take a
    few seconds while the serverless function and the Neon compute both wake.
11. **Delegation does not cascade.** If A delegates to B and B delegates to C, C cannot
    act on A's steps. This is intentional — chained authority is hard to audit — but it is
    a limitation rather than a feature.

---

## 26.11 Demonstration scenario

The deployed system supports every step in section 28 of the specification. The seeded
data makes most of them immediately available.

| # | Step | How to demonstrate |
| --- | --- | --- |
| 1 | Create an organization | Register at `/register`; departments, categories and three workflow templates are created automatically |
| 2 | Create multiple users | Sign in as `admin@nsu.demo` → Users → Add a user (seven already exist) |
| 3 | Create a memo | Sign in as `tanvir@nsu.demo` → New memo |
| 4 | Define a sequential workflow | On the draft, choose the "Purchase Request" template and assign a person to each position |
| 5 | Submit the memo | Submit memo — it goes to the first participant |
| 6 | Log in as the first participant | Sign in as that person; the memo is in their inbox |
| 7 | Comment, approve, reject or request changes | Use the decision panel on the memo |
| 8 | Memo moves to the next participant | The workflow sequence updates and the next person is notified |
| 9 | Complete workflow history | The Activity timeline on the memo detail page |
| 10 | Final approval or rejection | `NSU-2026-0002` is fully approved; `NSU-2026-0004` was rejected with a reason |
| 11 | Notifications | The Notifications screen, and the unread badge in the sidebar |
| 12 | Search and filtering | The Search screen — try `laboratory`, or filter by department, status or date range |
| 13 | Administrative functionality | Sign in as `admin@nsu.demo` — Organization, Users, Departments, Categories, Templates, Reports, Audit log |
| 14 | **A user from another organization cannot access the memo** | Sign in as `admin@acme.demo`, then open an NSU memo URL — `404`. The same holds for its attachment and PDF endpoints, and NSU memos never appear in Acme's search results |

Additional behaviour worth showing: **delegation** — `sadia@nsu.demo` has delegated to
`admin@nsu.demo`, so the Registrar can act on the Director's steps, and any such action
records both names.
