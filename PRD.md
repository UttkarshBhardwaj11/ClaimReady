# ClaimReady — Product Requirements Document

**Version:** 1.0 · **Status:** Built / prototype · **Owner:** Uttkarsh Bhardwaj

## 1. Problem

Candidates write resumes full of claims — “built dashboards”, “designed A/B tests”, “owned the roadmap” — but most interview prep tools test a generic question bank, not those claims. Candidates cannot see which claims hold up under follow-up questioning, which high-weight topics are thin, or what to practise first. Generic mock interviews also tend to grade confidence rather than evidence.

## 2. Goal

Build a free web prototype that turns resume claims into a role-weighted, evidence-backed interview-readiness report in under 30 minutes, then lets the candidate reassess the highest-leverage gaps in about 10 minutes.

### Success signals

- A candidate completes upload → diagnostic → interview → report without leaving the loop.
- Every technical and soft-skill score links to a verbatim quote or objective item.
- The report names a Top-3 prep plan ranked by market weight × evidence gap.
- A reassessment shows a comparable readiness delta and closed high-priority gaps.
- A candidate can delete all their data and invalidate the save link in one flow.

## 3. Non-goals

- Employment verification, reference checks, background checks, or hiring decisions.
- Resume writing or “add these keywords” advice.
- Live coding environments, take-home review, or salary negotiation.
- More than three roles in v1.
- Accounts, teams, payments, or recruiter dashboards.

## 4. Personas

1. **Fresher** — final-year student or recent graduate targeting an entry-level role. Needs to convert coursework/projects into application-level evidence. Target level 3.
2. **Career pivoter** — 2–8 years of experience moving into a new function. Has transferable evidence but must reason about trade-offs on core topics. Target level 4.

Both are privacy-sensitive and may have no tolerance for a long signup. The product must work without an account.

## 5. Roles and topic model

Three roles, eight topics each:

- **Product Manager** — product sense, user research, metrics, prioritisation, execution, stakeholders, technical fluency, go-to-market.
- **Data Analyst** — SQL, statistics & experimentation, data modelling, visualisation & storytelling, data quality, business acumen, stakeholder management, tooling.
- **Backend Engineer** — API design, data storage, distributed systems, reliability, performance, security, testing, code quality.

Each topic stores:

- `curriculumShare` (0.4 weight)
- `frequencyShare` (0.6 weight)
- `weight = 0.4 × curriculum + 0.6 × frequency`
- `targetFresher` / `targetPivoter`
- scenarios, keywords, and a coach rationale

Weights are snapshotted per assessment in `assessment_topics`, so historical reports do not move when the catalog changes.

Optional company calibration applies a small multiplier to a subset of topics (10 companies per role). It is explicitly directional guidance, not insider knowledge.

## 6. User flow

### 6.1 Landing

Explain the loop, the evidence principle, the three roles, and the privacy stance. Primary CTA: start. If a session exists, CTA becomes “Continue your assessment” and routes to the live assessment or latest report.

### 6.2 Upload & claims

- Accept PDF, DOCX, TXT, or pasted text; 5 MB max.
- Show a parse fallback to paste when extraction fails (scanned PDFs).
- Redact PII before any model call.
- Extract claims with kind (`skill`, `tool`, `role`, `project`, `soft`), label, detail, verbatim source snippet, and confidence (`explicit` / `implied`).
- Candidate can edit labels, uncheck claims, and add unstated skills/tools.
- Consent for anonymised analytics is opt-out without losing access.
- Explicit copy: “We don’t verify employment. Absence from your resume is not absence of ability.”

### 6.3 Calibration

- Choose role, seniority band, optional company.
- Preview the top market-weighted topics and the 0.4/0.6 formula.
- Starting an assessment snapshots weights and target levels.

### 6.4 Objective diagnostic

- 12 items for a baseline, 6 for a reassessment.
- One item per topic first, then fill by weight/claim relevance; reassessments exclude baseline items and focus on gap topics.
- Items are MCQ or artifact-based, with a hidden `correctIndex`.
- One question at a time, previous/next, progress bar, all items required.
- Scores recognition (level 2) vs missed (level 1); never treated as competency on its own.

### 6.5 Adaptive interview

- Deterministic branching. The model never chooses the next question.
- Topic order: missed diagnostic topics first, then claimed topics, then weight.
- Opening prompt anchors to a real claim when one maps to the topic.
- Strong answer → move on; thin answer → one concrete follow-up; skip is always allowed.
- Caps: 18 candidate turns / 20 coach turns for baseline; 8 / 10 for reassessment (3 focus topics).
- Each coach turn can expose “Why this question”.
- Optional browser speech-to-text; text remains the source of truth.
- Responses stream over SSE with a typing state.

### 6.6 Report

- Readiness score (0–100) with band copy.
- Summary from the evaluator.
- 2×2 SWOT: strengths, critical blind spots, unclaimed assets, low-priority gaps.
- Technical topic table: level, target, gap, weight, priority.
- Soft-skill cards: level, evidence quote.
- Evidence drawer: verbatim quote, question asked, rubric note, what the next level sounds like, and a flag form.
- Top-3 prep plan: what to move, why it matters, how to use an existing example, a drill, and a checklist.
- Reassessment delta: baseline vs current readiness, gaps closed, topics moved, per-topic marker.
- Actions: reassess, copy private save link, print/save PDF.
- Data controls: hard delete with typed confirmation.

### 6.7 Magic link

`/s/[token]` attaches the session cookie and redirects to the latest assessment or report. Invalid or deleted tokens route home with an error.

## 7. Scoring requirements

- Competence levels 1–5: Recognition, Concept, Application, Reasoning, Depth.
- `gap = max(0, target − level)`; `priority = weight × gap`.
- `readiness = Σ(level/5 × 100 × weight) / Σ(weight)` over technical topics.
- A high-priority gap is `priority ≥ 0.15`; a “closed” gap moves from below 3 to 3+.
- Soft-skill dimensions: structured communication, ownership, trade-off navigation, stakeholder empathy. Reported, not weighted.
- Evidence rule: every score must reference a candidate turn or an objective item. Quotes are substring-verified against the transcript; invalid quotes are rejected and replaced with a deterministic quote.

## 8. AI requirements

- Gemini is optional and server-side only.
- Used for: resume claim extraction and final topic/soft-skill evaluation.
- Not used for: interview branching, weights, target levels, or readiness arithmetic.
- Without `GEMINI_API_KEY`, a deterministic engine provides the entire loop.
- Extracted snippets must be verbatim substrings of the redacted resume; otherwise fall back.
- The evaluator must return valid JSON; invalid output falls back per topic.
- Prompts never receive raw PII.

## 9. Data model

Postgres tables (all keyed by UUID, timestamps in UTC):

`sessions`, `resumes`, `claims`, `assessments`, `assessment_topics`, `diagnostic_responses`, `interview_turns`, `topic_scores`, `score_flags`, `analytics_events`.

- `sessions` own a bearer `token` for magic links and the cookie session.
- `assessments` link to an optional baseline for reassessments and store `focus_topic_ids`.
- `topic_scores` store weight, target, gap, priority, evidence turn/quote, and rubric note.
- Deleting a session cascades to every child row.
- With no `DATABASE_URL`, a JSON file store implements the same interface.

## 10. Analytics events

Server-side allow-list, opt-out respected:

- `resume_uploaded` — file type, claim count, parse latency, engine
- `claims_confirmed` — edits, unstated skills added
- `calibration_selected` — role, seniority, company flag
- `objective_test_completed` — score %, duration, kind
- `interview_turn_submitted` — topic, turn number, input mode, probe depth
- `interview_completed` — turns, topics verified fast/probed deep, skips, engine
- `reassessment_started` / `reassessment_completed` — focus topics, days, delta, gaps closed
- `score_flagged` — topic, level, soft flag, reason
- Client allow-list: `evidence_drawer_opened`, `report_viewed`, `prep_expanded`, `stt_used`, `save_link_copied`, `swot_viewed`
- `session_deleted`

## 11. Non-functional requirements

- **Privacy:** PII redaction before model calls; no secrets in the client; `.env*` git-ignored; hard delete.
- **Security:** signed HTTP-only `SameSite=Lax` cookie; same-origin check on mutations; session ownership checks on every route; correct answers never serialised to the client.
- **Reliability:** analytics failures never break the loop; model failures fall back deterministically; file-store mode works offline.
- **Accessibility:** semantic landmarks, skip link, focus-visible styles, keyboard-operable options, ARIA labels, reduced-motion support.
- **Performance:** report renders server-side; interview responses stream; no client-side model keys.
- **Responsive:** usable from 360 px to desktop.

## 12. Acceptance criteria

- A new candidate can go from resume to report without an account.
- The diagnostic requires all items and cannot leak answers.
- The interview completes within the turn cap and always produces a report.
- Every technical score has either a transcript quote or an objective-check reference.
- Reassessment excludes baseline diagnostic items and focuses on up to three gap topics.
- A flag is stored with a reason category and optional text.
- Delete removes all child data and invalidates the cookie and magic link.
- `npm run build`, `npm run lint`, and `npm run smoke` pass.
- The app runs without `GEMINI_API_KEY` and automatically uses Gemini when the key exists.

## 13. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| AI scores feel arbitrary | Evidence drawer, rubric notes, flags, deterministic fallback, explicit “fallible” disclaimer. |
| Candidate inflates claims | We only test claims; we never suggest new experience; added skills are labelled as candidate-added. |
| PII leaks to a model | Redaction before calls; raw text never sent. |
| Resume inflation pressure | Copy frames gaps as next builds, not verdicts; skip is always allowed. |
| Neon cold start / connection resets | Pooled connection, connection timeout, retry-friendly request design, smoke test against production build. |
| Scope creep across roles | Three roles, eight topics each; catalog changes require a product decision. |

## 14. Future work

- More roles and locale-specific weights.
- Recruiter-shareable reports with explicit consent.
- Resume rewrite suggestions grounded only in demonstrated evidence.
- Longitudinal practice history across sessions (with an account).
- Automated 90-day resume purge job.
