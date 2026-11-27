# ClaimReady

**Make your resume claims interview-ready.**

ClaimReady is an interview-readiness lab. Upload a resume, confirm what it actually claims, take a role-weighted diagnostic and an adaptive mock interview, then get evidence-backed scores, a 2×2 SWOT, and a Top-3 prep plan. Reassess later to see what moved.

It is a practice and coaching tool, **not** an employment verification, background-check, or hiring service. We test claims; we never suggest inventing experience.

---

## Live app

- Production: [claimready-two.vercel.app](https://claimready-two.vercel.app)
- Stack: Next.js 16 (App Router) · React 19 · TypeScript · Neon Postgres · Vercel
- AI: optional Google Gemini (server-side key). Without a key the app runs a deterministic offline engine with the same product loop.

---

## The product loop

1. **Upload & parse** — PDF, DOCX, TXT, or pasted text (5 MB max). Name, email, phone, links, and street addresses are redacted before any model call.
2. **Confirm claims** — review extracted roles, projects, skills, tools, and implied soft skills. Uncheck anything you do not want tested; add a skill the resume leaves out.
3. **Calibrate** — choose one of three roles, a seniority band (Fresher target 3 / Career Pivoter target 4), and an optional curated company emphasis.
4. **Diagnostic** — 12 objective items (6 for a reassessment) separate recognition and concept from application. Correct answers never reach the browser before submission.
5. **Adaptive interview** — branching is deterministic: strong answers move on, thin answers get one concrete follow-up, and every topic allows “Not sure / skip”. Gemini is used only for claim extraction and final evaluation, never to decide the next question.
6. **Report** — weighted readiness score, verbatim evidence for every technical and soft-skill score, SWOT, Top-3 prep plan, score flags, and a private save link.
7. **Reassess** — a shorter 10-minute pass focused on the three highest weight × gap topics, with a baseline-vs-now delta.
8. **Delete** — a hard, cascading delete removes the resume, claims, assessments, diagnostic responses, transcript, scores, flags, and analytics events.

### Roles

| Role | Topics | Weights |
| --- | --- | --- |
| Product Manager | 8 | 0.4 × curriculum share + 0.6 × interview frequency |
| Data Analyst | 8 | same formula, locked per role |
| Backend Engineer | 8 | same formula, locked per role |

Company selection applies a small directional multiplier only. Self-ratings never move weights.

### Scoring

- `gap = max(0, targetLevel − competenceLevel)`
- `priority = weight × gap`
- `readiness = Σ(level / 5 × 100 × weight) / Σ(weight)` over technical topics
- Level 1 Recognition · 2 Concept · 3 Application · 4 Reasoning · 5 Depth
- Soft skills (structured communication, ownership, trade-off navigation, stakeholder empathy) are reported but not weighted into readiness.

Every score stores an `evidenceTurnId` or an objective-check reference plus a quote. Quotes are substring-verified against the transcript before rendering.

---

## Architecture

```
app/
  page.tsx                     landing
  start/                       upload → claims → calibration wizard
  assessment/[id]/             diagnostic + adaptive interview runner
  report/[id]/                 report, evidence drawer, SWOT, prep, delta, delete
  s/[token]/route.ts           private magic-link entry
  api/
    sessions/                  upload/parse, claims, calibration, link, delete
    assessments/[id]/          state, diagnostic, turns (SSE), flag, reassess
    analytics/                 allow-listed client events
lib/
  catalog.ts                   roles, topics, weights, companies
  diagnostic-items.ts          12 objective items per role
  diagnostic.ts                selection + scoring
  interview.ts                 deterministic branching + turn persistence
  evaluate.ts                  deterministic scoring, optional Gemini merge
  evidence.ts                  verbatim quote verification
  report.ts                    readiness, SWOT, prep plan, delta
  resume/                      PII redaction, PDF/DOCX parsing, claim extraction
  db/                          store interface, file store, Postgres store
  auth.ts                      signed HTTP-only session cookie + magic links
scripts/
  provision-neon.mjs           create/find a Neon project and write DATABASE_URL
  db-setup.mjs                 apply schema.sql
  smoke-test.mjs               full API loop against a running production build
```

### Persistence

- `DATABASE_URL` set → Postgres (Neon). Schema in `scripts/schema.sql`, 10 tables.
- `DATABASE_URL` empty → local JSON file at `.data/claimready.json`.
- The store interface is shared, so the app behaves identically in both modes.

### AI modes

- `GEMINI_API_KEY` empty → deterministic extraction/evaluation. Fully functional, no network calls.
- `GEMINI_API_KEY` set → Gemini handles claim extraction and final evaluation. Extracted claim snippets must be verbatim substrings of the redacted resume; otherwise the deterministic result is used. The interview plan stays deterministic.

The key is server-side and shared by all users of the deployment. It is never sent to the browser.

---

## Local setup

```bash
npm install
cp .env.example .env.local      # Windows: copy .env.example .env.local
# fill DATABASE_URL and SESSION_SECRET (both optional for a file-store demo)
npm run db:setup                # only when DATABASE_URL is set
npm run dev                     # http://localhost:3000
```

Useful commands:

```bash
npm run lint                    # tsc --noEmit
npm run build                   # production build
npm run start                   # serve the production build
npm run smoke                   # end-to-end API + report + delete check
node scripts/provision-neon.mjs # create/find Neon project, write pooled DATABASE_URL
node scripts/db-setup.mjs       # apply schema
```

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | recommended | Neon pooled Postgres URL (`-pooler` host, `sslmode=require`). Empty → file store. |
| `SESSION_SECRET` | production | Signs the HTTP-only session cookie. 32+ random bytes. |
| `GEMINI_API_KEY` | optional | Enables Gemini extraction/evaluation. Empty → offline engine. |
| `GEMINI_MODEL` | optional | Defaults to `gemini-2.5-flash`. |
| `NEXT_PUBLIC_APP_URL` | optional | Canonical origin for magic links. Falls back to the request host. |
| `NEON_API_KEY` | provisioning only | Used by `scripts/provision-neon.mjs`. |
| `GITHUB_TOKEN` | provisioning only | Used to create/push the repository. |
| `VERCEL_TOKEN` | deployment only | Used to create the Vercel project and env vars. |

Never commit `.env.local`. The repo `.gitignore` blocks every `.env*` file except `.env.example`.

---

## Deploying to Vercel

1. Push this directory to a GitHub repository.
2. Import the repo in Vercel (framework preset: Next.js; no build overrides needed).
3. Add `DATABASE_URL`, `SESSION_SECRET`, and optionally `GEMINI_API_KEY` / `NEXT_PUBLIC_APP_URL` as Production + Preview env vars.
4. Deploy. The build does not need a database connection.
5. Run `node scripts/db-setup.mjs` once against the production database if the schema is not applied yet.
6. Set `NEXT_PUBLIC_APP_URL` to the final domain (for example `https://claimready.vercel.app`) and redeploy so magic links use it.

Route handlers run on the Node.js runtime. Upload parsing and the final evaluation use `maxDuration = 60`; the interview itself streams over Server-Sent Events.

---

## Privacy & data handling

- Raw resume text is stored so the candidate can review claims and the report; a redacted copy is what models see.
- Sessions are cookie-scoped; magic links are bearer tokens, so they should be treated like passwords.
- Analytics are opt-out at upload time and are allow-listed server-side.
- Deletion is a hard cascade with no soft-delete window exposed in the product.
- Production should purge resume text after 90 days of inactivity (operational policy documented in `/privacy`).

See `/privacy` in the app for the candidate-facing notice.

---

## Limitations

- Three roles only, with curated weights; this is a prototype, not a market-wide benchmark.
- AI scoring is fallible. Every score links to evidence and can be flagged for review.
- The diagnostic tests recognition/concept, not live coding or take-home work.
- Company calibration is directional guidance from public interview patterns, not insider knowledge or a verbatim question bank.
