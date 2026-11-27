"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { ROLE_META } from "@/lib/catalog";
import type { ReportBundle, ReportTopic } from "@/lib/assessment";

const LEVEL_LABELS = ["", "Recognition", "Concept", "Application", "Reasoning", "Depth"];

const FLAG_REASONS = [
  { value: "wrong_evidence", label: "The evidence does not support this score" },
  { value: "level_too_low", label: "The level is too low" },
  { value: "level_too_high", label: "The level is too high" },
  { value: "rubric_unclear", label: "The rubric is unclear" },
  { value: "other", label: "Something else" },
];

function levelLabel(level: number): string {
  const index = Math.min(5, Math.max(1, Math.round(level)));
  return LEVEL_LABELS[index];
}

function readinessBand(score: number): { label: string; note: string } {
  if (score >= 80) return { label: "Strong evidence", note: "Most weighted topics clear the target band. Protect the strengths and close the last gap." };
  if (score >= 65) return { label: "Close", note: "The core is there. One or two weighted gaps are what an interviewer will find." };
  if (score >= 50) return { label: "Developing", note: "You can talk about the work; the reasoning and trade-offs are still thin." };
  return { label: "Early", note: "This is a starting line, not a verdict. The prep plan below is the shortest path up." };
}

function LevelBar({ level, low }: { level: number; low?: boolean }) {
  const full = Math.floor(level);
  const half = level - full >= 0.5;
  return (
    <span className={`level-bar ${low ? "low" : ""}`} aria-label={`Level ${level.toFixed(1)} of 5`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <i
          key={i}
          className={i < full ? "filled" : i === full && half ? "partial" : ""}
        />
      ))}
    </span>
  );
}

function SoftDots({ level }: { level: number }) {
  const rounded = Math.round(level);
  return (
    <span className="soft-dots" aria-label={`Level ${level.toFixed(1)} of 5`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} className={i < rounded ? "filled" : ""} />
      ))}
    </span>
  );
}

export default function ReportView({ bundle }: { bundle: ReportBundle }) {
  const router = useRouter();
  const { assessment, session, swotEnriched, prep, delta, baselineAssessment } = bundle;
  const readiness = assessment.readinessScore ?? 0;
  const band = readinessBand(readiness);
  const roleMeta = ROLE_META[assessment.role];

  const [drawerTopic, setDrawerTopic] = useState<ReportTopic | null>(null);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [flagReason, setFlagReason] = useState("wrong_evidence");
  const [flagText, setFlagText] = useState("");
  const [flagBusy, setFlagBusy] = useState(false);
  const [flagDone, setFlagDone] = useState(false);

  const [linkBusy, setLinkBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reassessBusy, setReassessBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "report_viewed",
        properties: {
          assessment_id: assessment.id,
          kind: assessment.kind,
          readiness_score: readiness,
        },
      }),
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setDrawerTopic(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function openDrawer(topic: ReportTopic) {
    setDrawerTopic(topic);
    setFlagReason("wrong_evidence");
    setFlagText("");
    setFlagDone(false);
    setError(null);
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "evidence_drawer_opened",
        properties: {
          topic_id: topic.topicId,
          assigned_level: topic.competenceLevel,
          is_soft_skill: topic.kind === "soft",
        },
      }),
    }).catch(() => {});
  }

  async function copyLink() {
    setLinkBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/sessions/${session.id}/link`);
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setError(data.error ?? "Could not create a save link.");
        return;
      }
      await navigator.clipboard.writeText(data.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2600);
      void fetch("/api/analytics", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "save_link_copied", properties: {} }),
      }).catch(() => {});
    } catch {
      setError("Could not copy the link. Your browser may be blocking clipboard access.");
    } finally {
      setLinkBusy(false);
    }
  }

  async function startReassessment() {
    setReassessBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/assessments/${assessment.id}/reassess`, { method: "POST" });
      const data = (await response.json()) as { assessmentId?: string; error?: string };
      if (!response.ok || !data.assessmentId) {
        setError(data.error ?? "Could not start a reassessment.");
        return;
      }
      router.push(`/assessment/${data.assessmentId}`);
    } catch {
      setError("Network error while starting the reassessment.");
    } finally {
      setReassessBusy(false);
    }
  }

  async function deleteEverything() {
    setDeleteBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/sessions/${session.id}/delete`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirm: deleteText.trim() }),
      });
      const data = (await response.json()) as { deleted?: boolean; error?: string };
      if (!response.ok || !data.deleted) {
        setError(data.error ?? "Could not delete your data.");
        return;
      }
      router.push("/?deleted=1");
      router.refresh();
    } catch {
      setError("Network error while deleting your data.");
    } finally {
      setDeleteBusy(false);
    }
  }

  async function submitFlag() {
    if (!drawerTopic) return;
    setFlagBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/assessments/${assessment.id}/flag`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          topicScoreId: drawerTopic.id,
          reasonCategory: flagReason,
          reasonText: flagText,
        }),
      });
      const data = (await response.json()) as { flagged?: boolean; error?: string };
      if (!response.ok || !data.flagged) {
        setError(data.error ?? "Could not submit the flag.");
        return;
      }
      setFlagged(new Set([...flagged, drawerTopic.id]));
      setFlagDone(true);
    } catch {
      setError("Network error while submitting the flag.");
    } finally {
      setFlagBusy(false);
    }
  }

  const ringStyle = { "--score": readiness } as CSSProperties;

  return (
    <div className="container report-page">
      <section className="card report-hero">
        <div className="score-ring" style={ringStyle}>
          <div className="score-ring-inner">
            <strong>{Math.round(readiness)}</strong>
            <small>of 100</small>
          </div>
        </div>
        <div className="report-hero-copy">
          <span className="eyebrow">
            {assessment.kind === "reassessment" ? "Reassessment report" : "Readiness report"}
          </span>
          <h1>
            {band.label}: {roleMeta.label}
          </h1>
          <p>{assessment.summary ?? band.note}</p>
          <div className="report-chips">
            <span className="badge badge-neutral badge-lg">
              {assessment.seniority === "fresher" ? "Fresher band" : "Career-pivoter band"}
            </span>
            {assessment.company && <span className="badge badge-neutral badge-lg">{assessment.company}</span>}
            <span className="badge badge-green badge-lg">{bundle.evidenceVerified} evidence-linked scores</span>
            <span className={`badge badge-lg ${bundle.highPriorityGaps > 0 ? "badge-coral" : "badge-green"}`}>
              {bundle.highPriorityGaps} high-priority {bundle.highPriorityGaps === 1 ? "gap" : "gaps"}
            </span>
            {bundle.flagsCount > 0 && (
              <span className="badge badge-soft badge-lg">{bundle.flagsCount} flagged for review</span>
            )}
          </div>
          <div className="report-actions">
            <button type="button" className="btn btn-primary" onClick={startReassessment} disabled={reassessBusy}>
              {reassessBusy ? "Setting up…" : "Reassess in ~10 min"}
            </button>
            <button type="button" className="btn btn-outline" onClick={copyLink} disabled={linkBusy}>
              {copied ? "Link copied ✓" : linkBusy ? "Creating link…" : "Copy private save link"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
              Print / save PDF
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: 14 }}>
          {error}
        </div>
      )}

      {delta && (
        <section className="delta-banner" aria-label="Reassessment delta">
          <div className="delta-stat">
            <span>Readiness</span>
            <strong>{Math.round(delta.currentReadiness)}</strong>
            <small>
              baseline {Math.round(delta.baselineReadiness)} · {delta.scoreDelta >= 0 ? "+" : ""}
              {delta.scoreDelta.toFixed(1)}
            </small>
          </div>
          <div className="delta-stat">
            <span>High-priority gaps closed</span>
            <strong>
              {delta.cccrCount}/{delta.highPriorityGaps}
            </strong>
            <small>weight × gap ≥ 0.15, baseline below level 3</small>
          </div>
          <div className="delta-stat">
            <span>Topics moved</span>
            <strong>{delta.topics.filter((topic) => topic.delta > 0).length}</strong>
            <small>of {delta.topics.length} reassessed topics</small>
          </div>
          <div className="delta-stat">
            <span>Baseline</span>
            <strong>{baselineAssessment ? new Date(baselineAssessment.completedAt ?? baselineAssessment.startedAt).toLocaleDateString() : "—"}</strong>
            <small>{baselineAssessment ? `${Math.max(0, Math.round((Date.now() - new Date(baselineAssessment.completedAt ?? baselineAssessment.startedAt).getTime()) / 86_400_000))} days ago` : "No baseline on file"}</small>
          </div>
        </section>
      )}

      <section className="report-section" aria-labelledby="swot-heading">
        <div className="report-section-head">
          <div>
            <h2 id="swot-heading">The 2×2: what holds up, what breaks</h2>
            <p>
              Quadrants use market weight × evidence level. Click any topic to see the verbatim
              transcript quote behind the score.
            </p>
          </div>
          <span className="tiny muted">All four quadrants are technical topics.</span>
        </div>

        <div className="swot-grid">
          <article className="swot-card strengths">
            <div className="swot-head">
              <h3>Strengths</h3>
              <span className="badge badge-green">Keep warm</span>
            </div>
            <p className="swot-desc">High weight, evidence at or above the target band.</p>
            <div className="swot-list">
              {swotEnriched.strengths.length === 0 && (
                <p className="swot-empty">
                  No high-weight strength cleared the evidence bar yet. That is a starting point, not
                  a verdict.
                </p>
              )}
              {swotEnriched.strengths.map((topic) => (
                <button type="button" className="swot-item" key={topic.topicId} onClick={() => openDrawer(topic)}>
                  <span className="swot-item-label">
                    {topic.label}
                    <small>{levelLabel(topic.competenceLevel)} · target {topic.targetLevel}</small>
                  </span>
                  <span className="swot-item-level">{topic.competenceLevel.toFixed(1)}</span>
                </button>
              ))}
            </div>
          </article>

          <article className="swot-card blind">
            <div className="swot-head">
              <h3>Critical blind spots</h3>
              <span className="badge badge-coral">Fix first</span>
            </div>
            <p className="swot-desc">Weighted gaps an interviewer is most likely to find.</p>
            <div className="swot-list">
              {swotEnriched.blindSpots.length === 0 && (
                <p className="swot-empty">
                  No critical blind spot crossed the weight × gap threshold. Keep the strengths warm.
                </p>
              )}
              {swotEnriched.blindSpots.map((topic) => (
                <button type="button" className="swot-item" key={topic.topicId} onClick={() => openDrawer(topic)}>
                  <span className="swot-item-label">
                    {topic.label}
                    <small>{levelLabel(topic.competenceLevel)} · gap {topic.gapSize.toFixed(1)}</small>
                  </span>
                  <span className="swot-item-level">{topic.competenceLevel.toFixed(1)}</span>
                </button>
              ))}
            </div>
          </article>

          <article className="swot-card unclaimed">
            <div className="swot-head">
              <h3>Unclaimed assets</h3>
              <span className="badge badge-soft">Surface these</span>
            </div>
            <p className="swot-desc">Demonstrated in the interview, but absent from your resume claims.</p>
            <div className="swot-list">
              {swotEnriched.unclaimed.length === 0 && (
                <p className="swot-empty">
                  Nothing demonstrated outside your resume yet. Add unstated skills next time to test
                  them.
                </p>
              )}
              {swotEnriched.unclaimed.map((topic) => (
                <button type="button" className="swot-item" key={topic.topicId} onClick={() => openDrawer(topic)}>
                  <span className="swot-item-label">
                    {topic.label}
                    <small>{levelLabel(topic.competenceLevel)} · not in claims</small>
                  </span>
                  <span className="swot-item-level">{topic.competenceLevel.toFixed(1)}</span>
                </button>
              ))}
            </div>
          </article>

          <article className="swot-card low">
            <div className="swot-head">
              <h3>Low-priority gaps</h3>
              <span className="badge badge-neutral">Later</span>
            </div>
            <p className="swot-desc">Real gaps with less market weight. Not worth your next hour.</p>
            <div className="swot-list">
              {swotEnriched.lowPriority.length === 0 && <p className="swot-empty">No low-priority gaps recorded.</p>}
              {swotEnriched.lowPriority.map((topic) => (
                <button type="button" className="swot-item" key={topic.topicId} onClick={() => openDrawer(topic)}>
                  <span className="swot-item-label">
                    {topic.label}
                    <small>{levelLabel(topic.competenceLevel)} · weight {(topic.weight * 100).toFixed(1)}%</small>
                  </span>
                  <span className="swot-item-level">{topic.competenceLevel.toFixed(1)}</span>
                </button>
              ))}
            </div>
          </article>
        </div>
      </section>

      <section className="report-section" aria-labelledby="scores-heading">
        <div className="report-section-head">
          <div>
            <h2 id="scores-heading">Technical topics, weighted</h2>
            <p>
              {roleMeta.label} weights: 0.4 × curriculum share + 0.6 × interview-question frequency.
              Your self-rating never moves them.
            </p>
          </div>
        </div>

        <div className="topic-table">
          <div className="topic-row head">
            <span>Topic</span>
            <span className="col-bar">Evidence level</span>
            <span className="col-level">Level</span>
            <span className="col-weight">Weight</span>
            <span />
          </div>
          {bundle.scores.map((topic) => (
            <div className="topic-row" key={topic.topicId}>
              <div className="topic-name">
                <strong>{topic.label}</strong>
                <span>
                  target {topic.targetLevel} · {topic.gapSize > 0 ? `gap ${topic.gapSize.toFixed(1)}` : "target met"}
                </span>
              </div>
              <LevelBar level={topic.competenceLevel} low={topic.competenceLevel < topic.targetLevel} />
              <span className="level-num">
                {topic.competenceLevel.toFixed(1)} / 5
                <span className="tiny muted" style={{ display: "block", fontWeight: 500 }}>
                  {levelLabel(topic.competenceLevel)}
                </span>
              </span>
              <span className="weight-cell">
                {(topic.weight * 100).toFixed(1)}%
                <small>priority {topic.priority.toFixed(2)}</small>
              </span>
              <button
                type="button"
                className="row-btn"
                onClick={() => openDrawer(topic)}
                aria-label={`See evidence for ${topic.label}`}
              >
                →
              </button>
            </div>
          ))}
        </div>
      </section>

      {bundle.softScores.length > 0 && (
        <section className="report-section" aria-labelledby="soft-heading">
          <div className="report-section-head">
            <div>
              <h2 id="soft-heading">How you came across</h2>
              <p>Soft-skill ratings are not weighted into readiness. They explain the delivery of the evidence.</p>
            </div>
          </div>
          <div className="soft-grid">
            {bundle.softScores.map((topic) => (
              <article className="soft-card" key={topic.topicId}>
                <div className="soft-card-head">
                  <h3>{topic.label}</h3>
                  <SoftDots level={topic.competenceLevel} />
                </div>
                <p className="soft-quote">“{topic.evidenceQuote}”</p>
                <button type="button" onClick={() => openDrawer(topic)}>
                  See evidence →
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="report-section" aria-labelledby="prep-heading">
        <div className="report-section-head">
          <div>
            <h2 id="prep-heading">Top 3 prep plan</h2>
            <p>Ranked by weight × gap. Each item uses evidence you already have — no new resume claims.</p>
          </div>
        </div>

        {prep.length === 0 ? (
          <div className="card" style={{ padding: 24 }}>
            <h3 style={{ fontSize: "1.1rem", marginBottom: 6 }}>No weighted gaps left.</h3>
            <p className="muted small">
              Every technical topic cleared its target band. Keep the examples warm and re-run this
              assessment before a real interview to check for drift.
            </p>
          </div>
        ) : (
          <div className="prep-grid">
            {prep.map((item, index) => (
              <article className="prep-card" key={item.topicId}>
                <span className="prep-rank">{index + 1}</span>
                <h3>{item.label}</h3>
                <p className="prep-what">{item.what}</p>
                <p>{item.why}</p>
                <p>{item.how}</p>
                <details
                  onToggle={(event) => {
                    if ((event.target as HTMLDetailsElement).open) {
                      void fetch("/api/analytics", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({ name: "prep_expanded", properties: { topic_id: item.topicId } }),
                      }).catch(() => {});
                    }
                  }}
                >
                  <summary>Drill &amp; checklist</summary>
                  <p className="small" style={{ marginTop: 8 }}>
                    {item.drill}
                  </p>
                  <ul className="prep-checklist">
                    {item.checklist.map((entry) => (
                      <li key={entry}>{entry}</li>
                    ))}
                  </ul>
                </details>
                {item.anchor && <p className="prep-anchor">Anchor claim: “{item.anchor}”</p>}
              </article>
            ))}
          </div>
        )}
      </section>

      {delta && delta.topics.length > 0 && (
        <section className="report-section" aria-labelledby="delta-heading">
          <div className="report-section-head">
            <div>
              <h2 id="delta-heading">What moved since baseline</h2>
              <p>Only topics present in both assessments are comparable. The marker shows the baseline level.</p>
            </div>
          </div>
          <div className="delta-list">
            <div className="delta-row head">
              <span>Topic</span>
              <span className="col-track">Baseline → now</span>
              <span>Δ</span>
              <span>Target</span>
            </div>
            {delta.topics.map((topic) => (
              <div className="delta-row" key={topic.topicId}>
                <div className="topic-name">
                  <strong>{topic.label}</strong>
                  <span>{topic.closed ? "high-priority gap closed" : topic.delta > 0 ? "moved up" : "unchanged"}</span>
                </div>
                <div className="delta-track">
                  <span className="delta-fill" style={{ width: `${(topic.currentLevel / 5) * 100}%` }} />
                  {topic.baselineLevel !== null && (
                    <span
                      className="delta-marker"
                      style={{ left: `calc(${(topic.baselineLevel / 5) * 100}% - 1px)` }}
                      aria-hidden="true"
                    />
                  )}
                </div>
                <span className={topic.delta > 0 ? "delta-up" : "delta-flat"}>
                  {topic.delta > 0 ? `+${topic.delta.toFixed(1)}` : topic.delta === 0 ? "0.0" : topic.delta.toFixed(1)}
                </span>
                <span className="weight-cell">
                  {topic.currentLevel.toFixed(1)} / {topic.targetLevel}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <details className="settings-card">
        <summary>Session, save link &amp; data deletion</summary>
        <div className="settings-body">
          <p className="small muted">
            This report lives behind a private cookie. Copy the link below to return on another
            device. Anyone with the link can open this session, so treat it like a password.
          </p>
          <div className="row">
            <button type="button" className="btn btn-outline btn-sm" onClick={copyLink} disabled={linkBusy}>
              {copied ? "Link copied ✓" : linkBusy ? "Creating…" : "Copy private save link"}
            </button>
            <a className="btn btn-ghost btn-sm" href="/start">
              Start a fresh assessment
            </a>
          </div>

          <div className="divider" />

          <p className="small" style={{ color: "var(--coral)" }}>
            <strong>Delete all my data.</strong> Hard-deletes the resume, claims, assessments,
            diagnostic answers, interview transcript, scores, flags, and analytics events. The save
            link stops working immediately.
          </p>
          {!deleteOpen ? (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setDeleteOpen(true)}>
              Delete all my data…
            </button>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              <label className="label" htmlFor="delete-confirm">
                Type DELETE to confirm
              </label>
              <input
                id="delete-confirm"
                className="input"
                value={deleteText}
                onChange={(event) => setDeleteText(event.target.value)}
                placeholder="DELETE"
                autoComplete="off"
              />
              <div className="row">
                <button
                  type="button"
                  className="btn btn-coral btn-sm"
                  onClick={deleteEverything}
                  disabled={deleteBusy || deleteText.trim() !== "DELETE"}
                >
                  {deleteBusy ? "Deleting…" : "Permanently delete everything"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setDeleteOpen(false);
                    setDeleteText("");
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </details>

      <p className="disclaimer">
        ClaimReady is a practice and coaching prototype. Scores are AI-assisted and fallible; every
        rating links to its evidence and can be flagged for review. This is not an employment
        verification, background check, or hiring decision. We never suggest adding experience,
        titles, metrics, or skills you have not demonstrated.
      </p>

      {drawerTopic && (
        <div
          className="drawer-backdrop"
          role="presentation"
          onClick={() => setDrawerTopic(null)}
        >
          <div
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="drawer-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="drawer-head">
              <div>
                <span className="eyebrow">{drawerTopic.kind === "soft" ? "Soft-skill evidence" : "Topic evidence"}</span>
                <h2 id="drawer-title">{drawerTopic.label}</h2>
              </div>
              <button
                type="button"
                className="drawer-close"
                onClick={() => setDrawerTopic(null)}
                aria-label="Close evidence drawer"
              >
                ×
              </button>
            </div>

            <div className="drawer-level">
              <span className="badge badge-lg badge-explicit">
                Level {drawerTopic.competenceLevel.toFixed(1)} · {levelLabel(drawerTopic.competenceLevel)}
              </span>
              {drawerTopic.kind === "technical" && (
                <span className="badge badge-lg badge-neutral">target {drawerTopic.targetLevel}</span>
              )}
              {drawerTopic.kind === "technical" && drawerTopic.weight > 0 && (
                <span className="badge badge-lg badge-neutral">weight {(drawerTopic.weight * 100).toFixed(1)}%</span>
              )}
              {flagged.has(drawerTopic.id) && <span className="badge badge-lg badge-coral">flagged for review</span>}
            </div>

            <blockquote className="drawer-quote">“{drawerTopic.evidenceQuote}”</blockquote>

            {drawerTopic.question && (
              <div className="drawer-block">
                <h3>The question asked</h3>
                <p>{drawerTopic.question}</p>
              </div>
            )}

            <div className="drawer-block">
              <h3>Why this level</h3>
              <p>{drawerTopic.rubricNote}</p>
            </div>

            {drawerTopic.coachWhy && (
              <div className="drawer-block">
                <h3>What this topic tests</h3>
                <p>{drawerTopic.coachWhy}</p>
              </div>
            )}

            <div className="drawer-block">
              <h3>What the next level sounds like</h3>
              <p>
                <strong>{drawerTopic.nextLevel}:</strong>{" "}
                {drawerTopic.nextLevel === "Depth"
                  ? "second-order effects, edge cases, cross-system implications, and lessons from ownership."
                  : drawerTopic.nextLevel === "Reasoning"
                    ? "weighing trade-offs, justifying decisions with constraints, and diagnosing failure modes."
                    : drawerTopic.nextLevel === "Application"
                      ? "applying it to a real scenario with clear inputs, decisions, and outcomes."
                      : drawerTopic.nextLevel === "Concept"
                        ? "explaining the mechanism in plain language without leaning on definitions."
                        : "recognising the term well enough to explain what it is for."}
              </p>
            </div>

            <div className="flag-form">
              <h3 className="label" style={{ marginBottom: 0 }}>
                Disagree with this score?
              </h3>
              {flagDone ? (
                <div className="alert alert-info">
                  Flagged for review. The evidence and your note are saved with this assessment.
                </div>
              ) : (
                <>
                  <select
                    className="select"
                    value={flagReason}
                    onChange={(event) => setFlagReason(event.target.value)}
                    aria-label="Reason for flagging"
                  >
                    {FLAG_REASONS.map((reason) => (
                      <option key={reason.value} value={reason.value}>
                        {reason.label}
                      </option>
                    ))}
                  </select>
                  <textarea
                    className="textarea"
                    style={{ minHeight: 90 }}
                    value={flagText}
                    onChange={(event) => setFlagText(event.target.value)}
                    placeholder="Optional: what did the scorer miss? Point to a specific part of your answer."
                    aria-label="Flag details"
                  />
                  <div className="row">
                    <button type="button" className="btn btn-outline btn-sm" onClick={submitFlag} disabled={flagBusy}>
                      {flagBusy ? "Submitting…" : "Flag this score"}
                    </button>
                    <span className="tiny muted">Flags do not change the score automatically.</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
