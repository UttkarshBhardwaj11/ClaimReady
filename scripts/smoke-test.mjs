import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { readEnvFile } from "./env.mjs";

const PORT = Number(process.env.SMOKE_PORT ?? 3100);
const EXTERNAL_BASE = process.env.SMOKE_BASE_URL;
const BASE = (EXTERNAL_BASE ?? `http://127.0.0.1:${PORT}`).replace(/\/$/, "");
const env = await readEnvFile();

const RESUME = `Priya Raman
Data Analyst · Bengaluru

SUMMARY
Analyst with three years of experience turning messy product data into decisions.

EXPERIENCE
Data Analyst, Northwind Retail (2023–2026)
- Wrote production SQL in PostgreSQL to build retention and cohort models for the growth team.
- Built dashboards in Looker and Tableau that replaced a weekly manual Excel report.
- Designed and analysed A/B tests on checkout, including power calculations and guardrail metrics.
- Partnered with product managers and engineers to define events and fix tracking gaps.
- Automated a Python pipeline that cut reporting time from two days to two hours.

Analyst, Brightline Studio (2022–2023)
- Modelled customer churn with logistic regression and presented trade-offs to non-technical stakeholders.
- Owned the experimentation calendar and documented decision rules.

SKILLS
SQL, Python, pandas, dbt, statistics, experimentation, data modelling, Lookbook, Tableau, stakeholder communication`;

const ANSWERS = [
  "I owned the SQL and cohort model end to end. The constraint was an incomplete events table, so I first reconciled definitions with engineering, then built the retention query in PostgreSQL and validated it against a manual sample. The trade-off was speed versus completeness: I shipped the core cohorts first and flagged the missing events. The outcome was a dashboard the growth team used weekly, and I would instrument the events earlier next time.",
  "In that experiment we had to choose between a stricter guardrail and a faster read. I calculated power first, then argued for a two-week run because the checkout sample was small. I rejected the shortcut of peeking daily since it inflated false positives. I presented the trade-off to product and we agreed on the longer window. The result was a clean decision, and the lesson was to document the stopping rule before launch.",
  "My approach is to start from the decision, not the chart. I define the metric, check the data quality, build a simple model in SQL or pandas, then sanity-check the result with a second method. For churn I compared logistic regression against a cohort baseline and explained the coefficients to stakeholders in plain language. The fragile part was class imbalance, so I reported precision and recall rather than accuracy alone.",
  "I worked with a product manager who wanted a dashboard for everything. I asked who would act on each metric and what decision it would change. We cut the list to three leading indicators and one guardrail. I built the Looker view, documented the definitions, and trained the team. The stakeholder impact was less noise and faster reviews. I would run that scoping conversation even earlier next time.",
];

function log(step, detail = "") {
  console.log(`✓ ${step}${detail ? ` — ${detail}` : ""}`);
}

async function waitForServer(timeoutMs = 90_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${BASE}/`);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await delay(500);
  }
  throw new Error("Next.js server did not become ready in time.");
}

function cookieFrom(response) {
  const values = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  const single = values.length > 0 ? values : [response.headers.get("set-cookie")].filter(Boolean);
  return single.map((value) => value.split(";")[0]).join("; ");
}

async function api(path, options = {}, cookie = "") {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { "content-type": "application/json" } : {}),
      ...(cookie ? { cookie } : {}),
      ...(options.headers ?? {}),
    },
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  return { response, data, cookie: cookieFrom(response) || cookie };
}

function parseSse(text) {
  const events = [];
  for (const block of text.split("\n\n")) {
    const lines = block.split("\n");
    const event = lines.find((line) => line.startsWith("event: "))?.slice(7);
    const dataLine = lines.find((line) => line.startsWith("data: "))?.slice(6);
    if (!event || !dataLine) continue;
    try {
      events.push({ event, data: JSON.parse(dataLine) });
    } catch {
      // ignore malformed
    }
  }
  return events;
}

async function postTurn(assessmentId, cookie, payload) {
  const response = await fetch(`${BASE}/api/assessments/${assessmentId}/turns`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`turn failed (${response.status}): ${text}`);
  const events = parseSse(text);
  const done = events.find((entry) => entry.event === "done")?.data ?? {};
  const coach = events
    .filter((entry) => entry.event === "delta")
    .map((entry) => entry.data.text)
    .join("");
  return { done: Boolean(done.done), reportUrl: done.reportUrl ?? null, coach };
}

let server;
try {
  if (!EXTERNAL_BASE) {
    server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
      env: { ...process.env, NODE_ENV: "production" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout.on("data", () => {});
    server.stderr.on("data", (chunk) => process.stderr.write(chunk));
  }

  await waitForServer();
  log("server ready", BASE);

  const created = await api("/api/sessions", {
    method: "POST",
    body: JSON.stringify({ text: RESUME, consentAnalytics: true }),
  });
  assert.equal(created.response.status, 200, JSON.stringify(created.data));
  assert.ok(created.data.sessionId, "session id returned");
  assert.ok(Array.isArray(created.data.claims) && created.data.claims.length >= 4, "claims extracted");
  const sessionId = created.data.sessionId;
  let cookie = created.cookie;
  assert.ok(cookie.includes("claimready_session"), "session cookie set");
  log("resume parsed", `${created.data.claims.length} claims, engine ${created.data.meta?.engine}`);

  const claimUpdate = await api(
    `/api/sessions/${sessionId}/claims`,
    {
      method: "PATCH",
      body: JSON.stringify({
        updates: created.data.claims.slice(0, 2).map((claim) => ({ id: claim.id, active: true })),
        added: [{ label: "dbt", kind: "tool" }],
      }),
    },
    cookie,
  );
  assert.equal(claimUpdate.response.status, 200, JSON.stringify(claimUpdate.data));
  assert.ok(claimUpdate.data.claims.some((claim) => claim.label === "dbt"), "added claim persisted");
  log("claims confirmed", `${claimUpdate.data.claims.length} active`);

  const calibration = await api(
    `/api/sessions/${sessionId}/calibration`,
    {
      method: "POST",
      body: JSON.stringify({ role: "data-analyst", seniority: "career-pivoter", company: "Meta" }),
    },
    cookie,
  );
  assert.equal(calibration.response.status, 200, JSON.stringify(calibration.data));
  const assessmentId = calibration.data.assessmentId;
  assert.ok(assessmentId, "assessment id returned");
  log("calibration saved", assessmentId);

  const runner = await api(`/api/assessments/${assessmentId}`, {}, cookie);
  assert.equal(runner.response.status, 200, JSON.stringify(runner.data));
  const items = runner.data.state.items;
  assert.ok(items.length >= 6, "diagnostic items returned");
  assert.equal(items[0].correctIndex, undefined, "correct answers are not leaked");
  log("diagnostic loaded", `${items.length} items`);

  const answers = Object.fromEntries(items.map((item, index) => [item.id, index % 4]));
  const diagnostic = await api(
    `/api/assessments/${assessmentId}/diagnostic`,
    { method: "POST", body: JSON.stringify({ answers, durationSec: 240 }) },
    cookie,
  );
  assert.equal(diagnostic.response.status, 200, JSON.stringify(diagnostic.data));
  assert.ok(diagnostic.data.state.turns.length > 0, "opening coach turn created");
  assert.equal(diagnostic.data.state.assessment.status, "interview", "moved to interview");
  log("diagnostic scored", `${diagnostic.data.state.diagnosticScore.correct}/${diagnostic.data.state.diagnosticScore.total}`);

  let turns = 0;
  let done = false;
  let reportUrl = null;
  while (!done && turns < 22) {
    const result = await postTurn(assessmentId, cookie, {
      content: ANSWERS[turns % ANSWERS.length],
      inputMode: "text",
      skip: false,
    });
    turns += 1;
    done = result.done;
    reportUrl = result.reportUrl ?? reportUrl;
    if (!result.coach && !done) throw new Error("coach returned no content");
  }
  assert.ok(done, "interview completed within turn cap");
  assert.ok(reportUrl, "report url returned");
  log("interview completed", `${turns} candidate turns`);

  const report = await fetch(`${BASE}${reportUrl}`, { headers: { cookie } });
  const reportHtml = await report.text();
  assert.equal(report.status, 200, "report page loads");
  assert.ok(/Readiness|readiness/i.test(reportHtml), "report contains readiness copy");
  assert.ok(/prep plan|Top 3/i.test(reportHtml), "report contains prep plan");
  assert.ok(reportHtml.includes("evidence"), "report mentions evidence");
  log("report rendered", `${reportHtml.length} bytes`);

  const link = await api(`/api/sessions/${sessionId}/link`, {}, cookie);
  assert.equal(link.response.status, 200, JSON.stringify(link.data));
  assert.ok(link.data.url.includes("/s/"), "magic link returned");
  const tokenPath = new URL(link.data.url).pathname;
  const magic = await fetch(`${BASE}${tokenPath}`, { redirect: "manual" });
  assert.ok([302, 307, 308].includes(magic.status), `magic link redirects (got ${magic.status})`);
  log("magic link works", tokenPath.slice(0, 12) + "…");

  const { default: pg } = await import("pg");
  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  const scoreRows = await client.query(
    "select id, topic_id, kind from topic_scores where assessment_id = $1 order by kind, priority desc limit 1",
    [assessmentId],
  );
  assert.ok(scoreRows.rows.length > 0, "topic scores persisted");
  const topicScoreId = scoreRows.rows[0].id;
  await client.end();

  const flag = await api(
    `/api/assessments/${assessmentId}/flag`,
    {
      method: "POST",
      body: JSON.stringify({ topicScoreId, reasonCategory: "wrong_evidence", reasonText: "Smoke test flag." }),
    },
    cookie,
  );
  assert.equal(flag.response.status, 200, JSON.stringify(flag.data));
  log("score flag recorded");

  const reassess = await api(`/api/assessments/${assessmentId}/reassess`, { method: "POST" }, cookie);
  assert.equal(reassess.response.status, 200, JSON.stringify(reassess.data));
  assert.ok(reassess.data.assessmentId, "reassessment created");
  log("reassessment created", reassess.data.assessmentId);

  const deleted = await api(
    `/api/sessions/${sessionId}/delete`,
    { method: "POST", body: JSON.stringify({ confirm: "DELETE" }) },
    cookie,
  );
  assert.equal(deleted.response.status, 200, JSON.stringify(deleted.data));
  const afterDelete = await api(`/api/assessments/${assessmentId}`, {}, cookie);
  assert.equal(afterDelete.response.status, 401, "session invalidated after delete");
  log("hard delete verified");

  console.log("\nAll smoke checks passed.");
} finally {
  if (server) {
    server.kill();
    await delay(400);
  }
}
