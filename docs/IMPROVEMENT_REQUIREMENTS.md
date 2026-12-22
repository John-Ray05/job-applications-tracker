# Job Application Tracker: Improvement Requirements

| | |
|---|---|
| **Document type** | Product and technical requirements (PRD + security review) |
| **Version** | 1.0 (draft for review) |
| **Date** | 13 December 2026 |
| **Baseline reviewed** | `master` @ `9955d17` ("Updated env example for AI assisted cover letter"), running locally at `http://localhost:3000` |
| **Stack** | Next.js 16.5 (App Router, Server Actions), React 19.3, Auth.js v5 beta, Prisma 7, Neon PostgreSQL, Gemini API |

---

## 1. Purpose and scope

This document defines the work needed to take the Job Application Tracker from a working prototype to a product ready for real users. It covers:

- **Security**: authentication, input handling, file upload, secrets, privacy, and HTTP hardening.
- **Functional scope**: features a job seeker expects from a tracker.
- **UI/UX**: information architecture, layout, visual design, and accessibility.
- **Front-end behavior**: feedback, error handling, optimistic updates, and data-loss prevention.
- **Non-functional**: performance, testing, observability, and operations.

Each requirement has an ID, a priority, the evidence that prompted it (file and line in the current code, or something observed in the running app), and acceptance criteria.

### 1.1 Priority definitions

| Priority | Meaning |
|---|---|
| **P0** | Must fix before any public or multi-user deployment. Security or data-loss risk. |
| **P1** | Required for a credible v1.0 release. |
| **P2** | Planned enhancement that improves retention and differentiation. |

### 1.2 What already works well

These are strengths to keep while making changes:

- **Per-user data isolation.** Every query and mutation is scoped by `userId` (`updateMany` and `deleteMany` with `{ id, userId }` in `lib/application-actions.ts`), so one user cannot read or change another user's records by guessing IDs.
- **Server-side validation** with Zod on every Server Action.
- **Passwords hashed** with bcrypt at cost 12.
- **Open-redirect protection** on `callbackUrl` (`sanitizeCallbackUrl` in `lib/auth-actions.ts`).
- **Session cookie is HttpOnly** (not readable from `document.cookie`, verified in the browser).
- **Secrets are not committed**: `.env` is git-ignored and only `.env.example` is tracked (verified).
- **Generic login error** ("Invalid email or password") that does not reveal whether the email exists.
- **AI disclosure** to the user that resume and job description are sent to Gemini.

---

## 2. Summary of findings

| ID | Area | Finding | Priority |
|---|---|---|---|
| SEC-01 | Security | Job URL accepts `javascript:` and `data:` schemes | P0 |
| SEC-02 | Security | No rate limiting on login, registration, uploads, or AI drafting | P0 |
| SEC-03 | Security | No HTTP security headers; `X-Powered-By` exposed | P0 |
| SEC-04 | Security | Passwords longer than 72 bytes are silently truncated by bcrypt | P1 |
| SEC-05 | Security | Registration reveals which emails have accounts | P1 |
| SEC-06 | Security | No email verification, password reset, or session revocation | P0 |
| SEC-07 | Security | Resume upload trusts file extension and MIME type; parser runs in the main server process | P1 |
| SEC-08 | Privacy | Resume PII has no export, deletion, retention, or consent controls | P0 |
| SEC-09 | Security | Internal operational details shown in user-facing errors | P1 |
| SEC-10 | Security | Dependency vulnerabilities; auth library on a beta release | P1 |
| SEC-11 | Security | Secret hygiene and least privilege in environment configuration | P1 |
| SEC-12 | Security | AI prompt-injection and output-handling rules not defined | P2 |
| FR-01 … FR-12 | Functional | Edit, search/filter, pipeline view, history, reminders, contacts, and more | P1–P2 |
| UX-01 … UX-10 | UI/UX | Dashboard layout, app shell, landing page, font bug, statistics, accessibility | P1–P2 |
| FE-01 … FE-09 | Front end | Unconfirmed delete, lost form input, silent failures, false "Draft saved" | P0–P1 |
| NFR-01 … NFR-07 | Non-functional | Over-fetching, no tests, no logging, `db push` in place of migrations | P1 |

---

## 3. Security requirements

### SEC-01: Restrict job posting URLs to http and https (P0)

**Evidence.** `lib/application-actions.ts:21-26` validates `jobUrl` with `z.string().url()`. Verified against the installed Zod version: `javascript:alert(1)` and `data:text/html,...` both pass validation and are stored. The value is rendered as `<a href={application.jobUrl}>` in `app/dashboard/application-row.tsx:84`. React 19 neutralises `javascript:` in `href` at render time, but the app should not depend on that, and other dangerous schemes are stored as-is.

**Requirement.** Accept only `http:` and `https:` URLs, on both client and server.

**Acceptance criteria.**
- Submitting `javascript:…`, `data:…`, `file:…`, or `vbscript:…` returns a field error: "Enter a link that starts with http:// or https://."
- Existing rows with a disallowed scheme are cleaned by a one-off migration script (set to `null`).
- Unit test covers each rejected scheme.

### SEC-02: Rate limiting and abuse protection (P0)

**Evidence.** None of `loginWithCredentials`, `registerUser`, `importResume`, or `draftCoverLetter` limits how often they can be called. The AI action calls a paid or quota-limited Gemini key on every request, so an attacker with a free account can exhaust the quota or create cost.

**Requirement.** Apply per-IP and per-account limits backed by a shared store (for example Upstash Redis or a Postgres table), not in-memory, so limits hold across serverless instances.

| Action | Suggested limit |
|---|---|
| Login | 5 failures per account per 15 min, then exponential back-off; 20 per IP per 15 min |
| Register | 5 per IP per hour |
| Resume import | 10 per user per hour |
| AI cover letter | 20 per user per day (configurable), plus a global daily budget |

**Acceptance criteria.**
- Exceeding a limit returns HTTP 429 or an action error with a "Try again in N minutes" message.
- Limits are configurable through environment variables.
- Failed-login lockouts are logged (see NFR-04).

### SEC-03: HTTP security headers (P0)

**Evidence.** Response headers observed on `/` and `/dashboard` contain `X-Powered-By: Next.js` and no `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options` / `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`, or `Permissions-Policy`. `next.config.ts` defines no `headers()`.

**Requirement.**
- Set `poweredByHeader: false` in `next.config.ts`.
- Add these headers to all routes:
  - `Content-Security-Policy` with a nonce for scripts, `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` plus the OAuth provider origins.
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (production only).
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`

**Acceptance criteria.** The production URL scores A or better on securityheaders.com, and the app still works (fonts, OAuth, Server Actions) with CSP in enforce mode.

### SEC-04: Password policy (P1)

**Evidence.** `lib/auth-actions.ts:21-24` allows passwords up to 128 characters, but bcrypt only uses the first 72 bytes. Two different long passwords that share a 72-byte prefix are treated as the same password, and the user is not told. The only strength rule is a minimum of 8 characters.

**Requirement.**
- Cap passwords at 72 UTF-8 bytes (or pre-hash with SHA-256 before bcrypt, or move to Argon2id).
- Reject passwords found in known breach lists using the Have I Been Pwned k-anonymity range API.
- Show a strength meter and the rules before the user submits.

**Acceptance criteria.** A password over 72 bytes is either rejected with a clear message or fully used in the hash. A known-breached password such as `password123` is rejected.

### SEC-05: Prevent account enumeration at registration (P1)

**Evidence.** `lib/auth-actions.ts:91-93` returns "An account with this email already exists." Anyone can check whether a given email address uses the service.

**Requirement.** After email verification is in place (SEC-06), registration always responds "Check your email to continue." If the email is already registered, send that address a "someone tried to sign up with your email" message instead of a verification link.

**Acceptance criteria.** Registration responses for new and existing emails are identical in content and similar in response time.

### SEC-06: Account lifecycle: verification, reset, sessions (P0)

**Evidence.**
- There is no email verification: `emailVerified` exists in the schema but is never set for credentials users.
- There is no "Forgot password" flow. A credentials user who forgets their password is locked out permanently.
- `auth.ts:69` uses JWT sessions with the default 30-day lifetime. Signing out clears the cookie, but a copied token stays valid until it expires, and there is no "sign out of all devices."
- `trustHost: true` (`auth.ts:70`) is safe only behind a platform that sets the `Host` header correctly. Other hosting needs `AUTH_URL`.

**Requirement.**
- Email verification on registration (token in `VerificationToken`, 24 h expiry). Unverified accounts cannot use AI features.
- Password reset by email: single-use token, 30 min expiry, all sessions invalidated after reset.
- Either switch to database sessions (the `Session` table already exists), or add a `tokenVersion` column on `User`, checked in the `jwt` callback, so sessions can be revoked.
- Session `maxAge` of 7 days with sliding renewal; "Sign out everywhere" on the account page.
- Optional TOTP two-factor authentication (P2).
- Set `AUTH_URL` explicitly in production and document it.

**Acceptance criteria.** A user can reset a forgotten password end to end. After "Sign out everywhere," a previously captured session cookie is rejected.

### SEC-07: Harden resume upload and parsing (P1)

**Evidence.** `lib/career-actions.ts:29-41` chooses a parser from the file name or the browser-supplied MIME type, both of which the client controls. `pdf-parse` and `mammoth` run in the main server process on untrusted files. A crafted file (a decompression bomb or a pathological PDF) could pin the CPU or exhaust memory. The 5 MB limit is good.

**Requirement.**
- Detect file type from magic bytes (`%PDF-` for PDF, a ZIP header with `word/document.xml` for DOCX).
- Cap PDF pages (for example 10) and parsing time (for example 10 s, using a worker thread or a separate function).
- Reject DOCX files whose uncompressed size exceeds a threshold (for example 20 MB).
- Do not keep the original file. Only the extracted text is stored, which is already the case; document this.

**Acceptance criteria.** A file renamed from `.exe` to `.pdf` is rejected. A 1,000-page PDF is rejected without blocking other requests.

### SEC-08: Privacy and data rights for resume PII (P0)

**Evidence.** Full resume text (name, phone, address, work history) is stored in plain text in `User.resumeText` and sent to Gemini. There is no way for users to download or delete their data or their account. If the free tier of the Gemini API is used, its terms may allow Google to use submitted content to improve its products. Confirm this against the current Gemini API terms before launch.

**Requirement.**
- **Consent:** explicit opt-in ("Send my resume to Google Gemini to draft cover letters") stored with a timestamp, and revocable.
- **Paid tier:** use a paid or enterprise Gemini tier (or another provider) whose terms exclude training on customer data, for any production use.
- **Data export:** a JSON or CSV download of all applications, resume text, and cover letters.
- **Deletion:** "Delete resume" and "Delete account" (cascades already exist in the schema), with re-authentication before deleting.
- **Retention:** a documented retention period for inactive accounts.
- **Legal pages:** Privacy Policy and Terms of Service linked from the footer and the registration form.
- **Encryption:** encrypt `resumeText` and `coverLetter` at the application level (P2).

**Acceptance criteria.** A user can export and permanently delete all of their data without contacting support. AI drafting is unavailable until consent is given.

### SEC-09: Do not expose internal details in user-facing errors (P1)

**Evidence.** Users can see messages such as "Run `npx prisma db push`…" (`lib/career-actions.ts:52`, `:127`) and "Check database setup" (`app/dashboard/application-row.tsx:145`).

**Requirement.** Show a friendly message with a correlation ID ("Something went wrong. Reference: 8F3K2"). Log the full error server-side (NFR-04).

**Acceptance criteria.** No user-visible string mentions Prisma, the database, schema commands, or stack traces.

### SEC-10: Dependency and supply-chain hygiene (P1)

**Evidence.** `npm audit --omit=dev` reports 3 high-severity advisories, in the transitive `effect` package. `next-auth` is pinned to `5.0.0-beta.32`.

**Requirement.**
- Resolve or document every high and critical advisory before release.
- Enable Dependabot or Renovate with weekly updates, and run `npm audit --audit-level=high` in CI.
- Track Auth.js stable releases and plan the upgrade. Record the decision to ship on a beta release as an accepted risk.

### SEC-11: Secrets and least privilege (P1)

**Evidence.** The local `.env` holds AWS access keys, Neon realtime secrets, and other credentials that the code does not reference (variable names only were reviewed, not values). Unused credentials add risk without benefit.

**Requirement.**
- Remove credentials the app does not use. Scope the AWS keys to the minimum IAM policy if they are needed.
- Store production secrets in the hosting platform's secret manager, never in files.
- Validate required environment variables at startup with a Zod schema, and fail fast with a clear message.
- Rotate `AUTH_SECRET` and any key that has ever been shared, screenshotted, or pasted.

### SEC-12: AI safety and output handling (P2)

**Evidence.** User-supplied job descriptions are inserted directly into the prompt (`lib/career-actions.ts:109`). The output is currently shown only in a `<textarea>`, which is safe.

**Requirement.**
- Always render AI output as plain text, never as HTML or Markdown that becomes HTML.
- Wrap untrusted inputs in clear delimiters and instruct the model to treat them as data.
- Log token usage per user for cost tracking and abuse detection.

---

## 4. Functional requirements

| ID | Requirement | Priority | Notes and evidence |
|---|---|---|---|
| FR-01 | **Edit an application.** All fields, not only status, can be edited in a side panel or detail page. | P1 | Today only status can change. A typo in company or role requires delete and re-create. |
| FR-02 | **Correct dates.** Separate `savedAt` and `appliedAt` (nullable). `appliedAt` is set automatically when the status first moves to Applied and can be edited. | P1 | The row shows "Added Dec 13, 2026" from `appliedAt`, which defaults to `now()` even for Saved jobs, so the label and the data disagree. |
| FR-03 | **Search, filter, sort, paginate.** Free-text search on company, role, and notes. Filter by status, date range, and location. Sort by date, company, or last updated. Pagination or infinite scroll at 25 per page. | P1 | `page.tsx:18` loads every application at once. |
| FR-04 | **Pipeline (Kanban) view.** Columns per status with drag-and-drop between them, alongside the list view. | P2 | |
| FR-05 | **Status history and timeline.** A `StatusChange` table (from, to, timestamp) and an activity timeline on the detail page. | P1 | Needed for funnel metrics (UX-05). |
| FR-06 | **Interviews and events.** Interview rounds with date, time, type (phone, technical, onsite), interviewer, and notes. Optional .ics export. | P2 | |
| FR-07 | **Follow-up reminders.** A "Next action" date per application. A dashboard "Due today / overdue" panel and an optional email digest. | P2 | |
| FR-08 | **Contacts.** Recruiter and referrer name, email, phone, and LinkedIn, linked to applications. | P2 | |
| FR-09 | **Structured compensation.** `salaryMin`, `salaryMax`, `currency`, and `period` (year, month, hour) in place of free text. | P2 | The free-text field cannot be sorted or compared. |
| FR-10 | **Archive versus delete.** Soft delete (`deletedAt`) with a 30-day trash and restore. Archive for closed applications so they are hidden from the default view. | P1 | |
| FR-11 | **Import and export.** CSV import with column mapping; CSV and JSON export. | P2 | Also satisfies the export part of SEC-08. |
| FR-12 | **Account settings page.** Profile, password change, connected OAuth accounts, resume management, AI consent, data export, and account deletion. | P1 | |
| FR-13 | **Cover letter versions.** Keep previous drafts per application; regenerating never silently overwrites an edited draft (see FE-06). | P2 | |
| FR-14 | **Multi-line notes.** Notes use a textarea with a visible character count (2,000). | P1 | `add-application-form.tsx:152` uses a single-line `<input>` for a 2,000-character field. |

---

## 5. UI/UX requirements

### UX-01: Restructure the dashboard around the application list (P1)

**Evidence.** In the running app, the Add form and the Resume panel sit above the list, so on a laptop viewport the user scrolls past two full forms before seeing a single application.

**Requirement.**
- The list (or Kanban board) is the primary content, directly below the summary metrics.
- "New application" is a primary button in the page header that opens a modal or side drawer.
- The resume panel moves to Settings (FR-12), with a small "Resume: imported ✓ / missing" indicator near the AI feature.

### UX-02: Application shell and navigation (P1)

**Requirement.** A persistent header or sidebar with the product logo, navigation (Dashboard, Applications, Calendar, Settings), and a user menu (avatar, name, settings, sign out). Breadcrumbs on detail pages. The Sign-out button is in the user menu rather than shown as a primary action.

### UX-03: Landing page aimed at users, not developers (P1)

**Evidence.** `app/page.tsx:52-54` shows "Next.js · Neon PostgreSQL · Prisma · Auth.js" as the first line users see.

**Requirement.** Replace it with a value proposition, three feature highlights with screenshots, a call to action, and a footer with Privacy, Terms, and contact links. Move the tech stack to the README.

### UX-04: Fix the font and define a design system (P1)

**Evidence.** `app/layout.tsx` loads Geist, but `app/globals.css:25` sets `body { font-family: Arial, Helvetica, sans-serif; }`, so the whole app renders in Arial and the Geist download is wasted.

**Requirement.**
- Remove the Arial rule and apply `font-sans` on `<body>`.
- Define design tokens (colours, radius, spacing, shadows, type scale) in `@theme`, with one brand accent colour.
- Extract shared components (`Button`, `Input`, `Select`, `Textarea`, `Badge`, `Card`, `Dialog`, `Toast`). The same 150-character Tailwind class string is repeated more than 20 times across forms today.

### UX-05: Meaningful metrics (P1)

**Evidence.** The live dashboard shows **Total 1, Applied 0, Interviewing 0, Offers 0**. The one application is Saved, and Saved, Rejected, and Withdrawn have no tile, so the numbers do not add up.

**Requirement.**
- Status tiles that sum to the total (or a single segmented bar showing every status).
- Each tile is clickable and filters the list.
- Add a response rate (share of applications that moved past Applied), applications this week, and average days to first response (needs FR-05).

### UX-06: Clear visual hierarchy for row actions (P1)

**Requirement.**
- Each row shows status, role, company, location, date, and a single overflow menu (⋯) holding Edit, Draft cover letter, Archive, and Delete.
- Status is changed with a badge that opens a dropdown, so it is not a second control next to the badge.
- Delete is never a default visible button next to routine actions.
- Replace the "✨" emoji with an icon from the icon set.

### UX-07: Empty, loading, and error states (P1)

**Requirement.**
- **Empty:** an illustration, one-line guidance, a "Add your first application" button, and an optional "Import from CSV."
- **Loading:** skeleton rows and tiles in place of "Loading your dashboard..." text.
- **Error:** an `error.tsx` boundary per route with a retry button, and a `not-found.tsx` page.

### UX-08: Theme control (P2)

**Evidence.** Dark mode follows the operating system only.

**Requirement.** A Light / Dark / System toggle stored per user, with no flash of the wrong theme on load.

### UX-09: Accessibility to WCAG 2.2 AA (P1)

**Requirement.**
- Error banners on the login, register, and add forms use `role="alert"`. Some places already do; make it consistent.
- Field-level errors linked with `aria-describedby` and `aria-invalid`.
- Required fields marked with `aria-required` and a visually hidden "required," not only "*".
- Visible focus rings on every interactive element. Several inputs currently use `outline-none` with only a border-colour change.
- Text contrast of at least 4.5:1. Check `text-zinc-500` on `bg-zinc-900` in dark mode.
- Every flow can be completed with the keyboard alone, including Kanban (FR-04) with keyboard move controls.
- Automated axe checks in CI (NFR-02).

### UX-10: Responsive layout (P1)

**Requirement.** Design and test at 360, 768, 1024, and 1440 px wide. On mobile, rows become cards with the overflow menu, the "New application" form is full screen, and the Kanban board scrolls horizontally per column.

---

## 6. Front-end behavior requirements

### FE-01: Confirm destructive actions and allow undo (P0)

**Evidence.** `app/dashboard/application-row.tsx:118-129`: one click on Delete permanently removes the application, including its job description and cover letter, with no confirmation.

**Requirement.** Use soft delete (FR-10), and show a toast with "Undo" for 10 seconds. Permanent deletion from Trash, or deleting the account, needs a confirmation dialog naming the item.

### FE-02: Keep form input when submission fails (P0)

**Evidence.** React 19 resets a `<form action={…}>` after the action finishes. The login, register, and add-application forms use uncontrolled inputs with no `defaultValue`, so after a server-side validation error (for example an invalid URL) the user's input is cleared and must be retyped.

**Requirement.** Server Actions return the submitted values (excluding passwords) with field errors, and inputs use them as `defaultValue`. Alternatively, use a form library with client state.

**Acceptance criteria.** Submitting the add form with an invalid URL keeps all other fields filled and highlights only the URL field.

### FE-03: Field-level client validation (P1)

**Evidence.** Server Actions return only the first issue (`parsed.error.issues[0]`) as one banner.

**Requirement.** Share the Zod schemas between client and server. Validate on blur and on submit, and show every field error next to its field.

### FE-04: Success feedback and toasts (P1)

**Evidence.** After adding an application, the form resets silently. "Copy draft" (`application-row.tsx:142`) gives no feedback, and a clipboard failure is unhandled.

**Requirement.** A global toast system: "Application added," "Status updated to Interviewing," "Copied to clipboard," "Couldn't copy, select the text manually." Move focus to the new row after creation.

### FE-05: Optimistic status updates with rollback (P1)

**Evidence.** `updateJobApplicationStatus` returns `void`, and the row does not handle errors. If the update fails, the dropdown silently returns to the old value with no message.

**Requirement.** Use `useOptimistic` for status changes. On failure, roll back and show an error toast. Server Actions return a typed result (`{ ok: true } | { ok: false, error }`) instead of `void`.

### FE-06: Do not report a draft as saved when it is not (P0)

**Evidence.**
- `saveCoverLetterDraft` (`lib/career-actions.ts:69-81`) returns silently when validation fails. The letter textarea has no `maxLength`, so a letter over 10,000 characters is rejected by the server while the UI shows "Draft saved."
- The status line reads "Draft saved" when the panel first opens, before anything has been saved.
- There is no warning when leaving the page while a save is pending.
- Clicking "Draft cover letter" again replaces an edited letter without asking (`application-row.tsx:39`).

**Requirement.**
- The save action returns success or failure, and the UI shows "Saved," "Saving…," "Not saved: letter is over 10,000 characters," or "Not saved: retry."
- `maxLength` and a live character counter on both textareas.
- No status text until the first edit.
- A `beforeunload` prompt while a save is pending.
- Ask before regenerating over an edited letter, or keep versions (FR-13).

### FE-07: AI generation experience (P1)

**Requirement.** A progress indicator with elapsed time and a Cancel button. Stream the response so text appears as it is generated. Disable the button while the 100-character minimum is not met, with a counter ("62 / 100 characters"). Show the remaining daily quota (SEC-02).

### FE-08: Dates in the user's locale and timezone (P1)

**Evidence.** `app/dashboard/page.tsx:120` formats dates on the server with `toLocaleDateString("en-US")`. The server's timezone (UTC on most hosts) decides the date, so an application added in the evening in the Philippines (UTC+8) can show the wrong day.

**Requirement.** Send ISO timestamps to the client and format them with `Intl.DateTimeFormat` in the browser's locale and timezone, or store a timezone preference per user. Show relative times ("3 days ago") with the exact date on hover.

### FE-09: Keyboard shortcuts and productivity (P2)

**Requirement.** `N` for a new application, `/` to focus search, `Esc` to close dialogs, and arrow keys to move through the list. A `?` overlay lists the shortcuts.

---

## 7. Non-functional requirements

### NFR-01: Performance and data access (P1)

**Evidence.**
- `page.tsx:18-21` uses `findMany` with no `select`, so every row's full `jobDescription` (up to 12,000 characters) and `coverLetter` (up to 10,000) is sent to the browser on each dashboard load.
- The applications query and the resume query run one after the other.
- Stats are computed in JavaScript over the full list.

**Requirement.**
- Select only the fields the list shows. Load the job description and cover letter when the AI panel opens.
- Run independent queries in parallel (`Promise.all`).
- Compute counts with `groupBy({ by: ['status'] })`.
- Paginate (FR-03).

**Targets.** Dashboard Largest Contentful Paint under 2.5 s on a mid-range phone over 4G with 200 applications. Server Action p95 under 500 ms, excluding AI calls.

### NFR-02: Automated testing and CI (P1)

**Evidence.** `package.json` has no test script and the repository has no tests.

**Requirement.**
- **Unit tests** (Vitest) for Zod schemas, status helpers, and `sanitizeCallbackUrl`.
- **Integration tests** for every Server Action against a Neon branch or a local Postgres container, including the cross-user isolation case (user B cannot update or delete user A's application).
- **End-to-end tests** (Playwright): register, log in, add, edit, change status, delete with undo, import resume, and draft a letter with a mocked AI response.
- **CI pipeline** (GitHub Actions): lint, type-check, tests, `npm audit`, axe accessibility checks, and a build on every pull request.

**Target.** At least 80% line coverage on `lib/`.

### NFR-03: Database migrations and data model (P1)

**Evidence.** Scripts and error messages rely on `prisma db push`, which can drop data and keeps no migration history.

**Requirement.**
- Use `prisma migrate dev` locally and `prisma migrate deploy` in CI/CD, with migrations committed.
- Schema changes for FR-02, FR-05, FR-09, FR-10, and SEC-06.
- Add an index on `(userId, updatedAt)` for sorting.
- Use a Neon branch per preview deployment.

### NFR-04: Logging, monitoring, and audit (P1)

**Requirement.**
- Structured server logs (JSON) with a request or correlation ID. Never log passwords, tokens, or resume text.
- Error tracking (for example Sentry) on client and server, with source maps.
- A security audit log for sign-in success and failure, password change, email change, data export, and account deletion.
- Uptime monitoring and alerts on 5xx rate and AI error rate.

### NFR-05: Configuration and environments (P1)

**Requirement.** Separate development, preview, and production environments, each with its own database branch and secrets. Validate environment variables at boot (SEC-11). Feature flags for AI drafting and OAuth providers. Document every variable in `.env.example`.

### NFR-06: Documentation (P1)

**Evidence.** `README.md` is the unchanged `create-next-app` template.

**Requirement.** The README covers the product overview, architecture diagram, local setup (Neon, Auth.js secret, OAuth apps, Gemini key), scripts, testing, deployment, and troubleshooting. Add `SECURITY.md` with a vulnerability-reporting contact, and a `CONTRIBUTING.md`.

### NFR-07: Backups and recovery (P1)

**Requirement.** Turn on Neon point-in-time restore with at least 7 days of history in production. Document a restore runbook and test it once per quarter. Targets: RPO 24 h or less, RTO 4 h or less.

---

## 8. Delivery roadmap

| Phase | Goal | Scope | Rough effort |
|---|---|---|---|
| **1. Harden** | Safe to put in front of real users | SEC-01, 02, 03, 06, 08, 09; FE-01, 02, 06; NFR-03 | 2–3 weeks |
| **2. v1.0 polish** | Professional product feel | UX-01 to UX-07, UX-09, UX-10; FE-03 to FE-05, FE-07, FE-08; FR-01 to FR-03, FR-05, FR-10, FR-12, FR-14; SEC-04, 05, 07, 10, 11; NFR-01, 02, 04 to 07 | 4–6 weeks |
| **3. Differentiate** | Retention and power features | FR-04, 06 to 09, 11, 13; UX-08; FE-09; SEC-12; two-factor authentication | 4–6 weeks |

Effort estimates assume one full-stack developer and should be refined during sprint planning.

---

## 9. Open questions

1. **Audience.** Is this a personal tool, a free public product, or a paid SaaS? That decides how strict SEC-02 and SEC-08 must be and whether billing is in scope.
2. **AI provider and budget.** What daily spend cap is acceptable, and should a paid Gemini tier or another provider be used in production?
3. **Email provider.** SEC-06 and FR-07 need transactional email (for example Resend, Postmark, or SES). Which one?
4. **Hosting.** Vercel or another host? This affects `trustHost` and `AUTH_URL`, the header configuration, and the rate-limit store.
5. **OAuth.** Google and GitHub sign-in are coded but currently disabled (the `/api/auth/providers` endpoint lists only credentials). Should they be enabled for launch?
6. **Data residency.** Do any target users need data stored in a particular region?

---

## Appendix A: Review method

- **Code review** of every source file under `app/`, `lib/`, `auth.ts`, `proxy.ts`, `next.config.ts`, and `prisma/schema.prisma`.
- **Running-app review** at `http://localhost:3000` while signed in: dashboard layout, statistics, and the application row.
- **HTTP response headers** inspected on `/`, `/login`, `/register`, and `/dashboard`.
- **Zod URL validation** tested against the installed library version with `javascript:` and `data:` URLs.
- **Dependency audit** with `npm audit --omit=dev`.
- **Environment configuration:** only variable names were reviewed, never their values.

No changes were made to application code or data during this review.
