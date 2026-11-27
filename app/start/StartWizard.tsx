"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { companiesFor, effectiveWeights, ROLE_IDS, ROLE_META, topicsFor } from "@/lib/catalog";
import type { Claim, ClaimKind, RoleId, Seniority } from "@/lib/types";

type Step = "upload" | "claims" | "calibration";
type ClaimEdit = { label: string; detail: string; active: boolean };
type AddedClaim = { label: string; kind: ClaimKind };

const STEP_LABELS: Array<{ id: Step; label: string }> = [
  { id: "upload", label: "Upload" },
  { id: "claims", label: "Confirm claims" },
  { id: "calibration", label: "Calibrate role" },
];

function groupClaims(claims: Claim[]) {
  return {
    experience: claims.filter((claim) => claim.kind === "role" || claim.kind === "project"),
    skills: claims.filter((claim) => claim.kind === "skill" || claim.kind === "tool"),
    soft: claims.filter((claim) => claim.kind === "soft"),
  };
}

export default function StartWizard() {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState("");
  const [usePaste, setUsePaste] = useState(false);
  const [consent, setConsent] = useState(true);
  const [dragging, setDragging] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [meta, setMeta] = useState<{ wordCount: number; sections: string[]; engine: string } | null>(null);
  const [edits, setEdits] = useState<Record<string, ClaimEdit>>({});
  const [added, setAdded] = useState<AddedClaim[]>([]);
  const [addedInput, setAddedInput] = useState("");
  const [addedKind, setAddedKind] = useState<ClaimKind>("skill");

  const [role, setRole] = useState<RoleId | null>(null);
  const [seniority, setSeniority] = useState<Seniority>("career-pivoter");
  const [company, setCompany] = useState("");

  const grouped = useMemo(() => groupClaims(claims), [claims]);
  const activeCount = claims.filter((claim) => edits[claim.id]?.active !== false).length;

  const preview = useMemo(() => {
    if (!role) return [];
    const weights = effectiveWeights(role, company || null);
    return [...topicsFor(role)]
      .map((topic) => ({ ...topic, effectiveWeight: weights.get(topic.id) ?? topic.weight }))
      .sort((a, b) => b.effectiveWeight - a.effectiveWeight)
      .slice(0, 5);
  }, [role, company]);

  async function handleUpload(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!file && pasted.trim().length < 60) {
      setError("Choose a PDF/DOCX, or paste at least a few lines of your resume.");
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      if (file) form.append("file", file);
      else form.append("text", pasted);
      form.append("consentAnalytics", consent ? "true" : "false");

      const response = await fetch("/api/sessions", { method: "POST", body: form });
      const data = (await response.json()) as {
        sessionId?: string;
        claims?: Claim[];
        meta?: { wordCount: number; sections: string[]; engine: string };
        error?: string;
        fallback?: string;
      };

      if (!response.ok || !data.sessionId) {
        setError(data.error ?? "We could not read that resume. Try pasting the text instead.");
        if (data.fallback === "paste") setUsePaste(true);
        return;
      }

      setSessionId(data.sessionId);
      setClaims(data.claims ?? []);
      setMeta(data.meta ?? null);
      setEdits(
        Object.fromEntries(
          (data.claims ?? []).map((claim) => [claim.id, { label: claim.label, detail: claim.detail, active: true }]),
        ),
      );
      setStep("claims");
    } catch {
      setError("Network error while parsing the resume. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmClaims() {
    if (!sessionId) return;
    setError(null);
    setBusy(true);
    try {
      const updates = claims.map((claim) => ({
        id: claim.id,
        label: edits[claim.id]?.label ?? claim.label,
        detail: edits[claim.id]?.detail ?? claim.detail,
        kind: claim.kind,
        active: edits[claim.id]?.active !== false,
      }));
      const response = await fetch(`/api/sessions/${sessionId}/claims`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ updates, added }),
      });
      const data = (await response.json()) as { claims?: Claim[]; error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not save your claims.");
        return;
      }
      setClaims(data.claims ?? []);
      setStep("calibration");
    } catch {
      setError("Network error while saving claims.");
    } finally {
      setBusy(false);
    }
  }

  async function handleStart() {
    if (!sessionId || !role) return;
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/sessions/${sessionId}/calibration`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role, seniority, company: company || null }),
      });
      const data = (await response.json()) as { assessmentId?: string; error?: string };
      if (!response.ok || !data.assessmentId) {
        setError(data.error ?? "Could not start the assessment.");
        return;
      }
      router.push(`/assessment/${data.assessmentId}`);
    } catch {
      setError("Network error while starting the assessment.");
    } finally {
      setBusy(false);
    }
  }

  function addSkill() {
    const label = addedInput.trim();
    if (!label) return;
    if (added.some((entry) => entry.label.toLowerCase() === label.toLowerCase())) {
      setAddedInput("");
      return;
    }
    setAdded([...added, { label, kind: addedKind }]);
    setAddedInput("");
  }

  function selectFile(next: File | null) {
    if (!next) return;
    if (next.size > 5 * 1024 * 1024) {
      setError("That file is over 5 MB. Choose a smaller file or paste the text.");
      return;
    }
    setError(null);
    setFile(next);
    setUsePaste(false);
  }

  return (
    <div className="wizard-page">
      <div className="container wizard-shell">
        <div className="wizard-head">
          <div>
            <span className="eyebrow">Baseline assessment</span>
            <h1>Let&apos;s find the claims worth testing.</h1>
            <p className="muted" style={{ marginTop: 8, maxWidth: 620 }}>
              We do not verify employment. We help you practice backing up the claims you already
              make — and find the gaps a real interviewer would probe.
            </p>
          </div>
          <div className="badge badge-lg badge-neutral">~25–30 min baseline</div>
        </div>

        <ol className="stepper" aria-label="Assessment setup steps">
          {STEP_LABELS.map((entry, index) => {
            const order: Step[] = ["upload", "claims", "calibration"];
            const current = order.indexOf(step);
            const status = index < current ? "done" : index === current ? "active" : "";
            return (
              <li className={`stepper-item ${status}`} key={entry.id} aria-current={status === "active" ? "step" : undefined}>
                <span className="stepper-dot" aria-hidden="true">
                  {status === "done" ? "✓" : index + 1}
                </span>
                {entry.label}
              </li>
            );
          })}
        </ol>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        {step === "upload" && (
          <section className="card wizard-card" aria-labelledby="upload-heading">
            <h2 id="upload-heading" style={{ fontSize: "1.5rem", marginBottom: 6 }}>
              Start with the resume you&apos;d actually send.
            </h2>
            <p className="muted small" style={{ marginBottom: 20 }}>
              PDF or DOCX, up to 5 MB. Scanned PDFs may not parse — you can paste the text instead.
            </p>

            <form onSubmit={handleUpload}>
              {!usePaste ? (
                <>
                  <label
                    className={`upload-zone ${dragging ? "dragging" : ""}`}
                    onDragOver={(event) => {
                      event.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragging(false);
                      selectFile(event.dataTransfer.files?.[0] ?? null);
                    }}
                  >
                    <input
                      ref={fileInput}
                      type="file"
                      accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                      onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
                    />
                    <span className="upload-icon" aria-hidden="true">
                      ↑
                    </span>
                    <strong>{file ? file.name : "Drop your resume here, or browse"}</strong>
                    <span>{file ? "Ready to parse. You can review every claim next." : "PDF, DOCX, or TXT · max 5 MB"}</span>
                  </label>

                  <div className="upload-or">or</div>

                  <button type="button" className="btn btn-outline btn-block" onClick={() => setUsePaste(true)}>
                    Paste resume text instead
                  </button>
                </>
              ) : (
                <div className="paste-panel">
                  <div className="field">
                    <label htmlFor="resume-text">Resume text</label>
                    <textarea
                      id="resume-text"
                      className="textarea"
                      style={{ minHeight: 220 }}
                      value={pasted}
                      onChange={(event) => setPasted(event.target.value)}
                      placeholder="Paste your resume here. Include roles, projects, tools, and outcomes — the more context, the better the claims."
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ marginTop: 8 }}
                    onClick={() => setUsePaste(false)}
                  >
                    ← Upload a file instead
                  </button>
                </div>
              )}

              <div className="divider" />

              <label className="checkbox">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
                <span>
                  I agree to the <a href="/privacy" target="_blank" rel="noreferrer">privacy &amp; data notice</a>.
                  {consent
                    ? " I also allow anonymized prototype analytics; I can opt out without losing access."
                    : " I opt out of anonymized prototype analytics. I still get full access."}
                </span>
              </label>

              <div className="wizard-actions">
                <span className="muted tiny">
                  Names, emails, phone numbers, and addresses are stripped before any AI call.
                </span>
                <button className="btn btn-primary" type="submit" disabled={busy}>
                  {busy ? "Parsing your resume…" : "Extract my claims"}
                  {!busy && <span aria-hidden="true">→</span>}
                </button>
              </div>
            </form>
          </section>
        )}

        {step === "claims" && (
          <section aria-labelledby="claims-heading">
            <div className="card wizard-card" style={{ marginBottom: 16 }}>
              <div className="spread">
                <div>
                  <h2 id="claims-heading" style={{ fontSize: "1.5rem", marginBottom: 4 }}>
                    Here&apos;s what we think you claim.
                  </h2>
                  <p className="muted small">
                    {meta ? `${meta.wordCount} words · ${meta.engine === "gemini" ? "AI extraction" : "offline extraction"}` : "Review and correct anything before testing."}{" "}
                    Uncheck what you do not want tested.
                  </p>
                </div>
                <span className="badge badge-lg badge-green">{activeCount} active claims</span>
              </div>
            </div>

            <div className="claim-columns">
              <div>
                {claims.length === 0 && (
                  <div className="alert alert-warn" style={{ marginBottom: 16 }}>
                    We could not confidently extract claims from this resume. Add the skills and
                    experiences you want tested on the right — nothing is scored from omission alone.
                  </div>
                )}

                {grouped.experience.length > 0 && (
                  <ClaimGroup title="Roles & projects" claims={grouped.experience} edits={edits} setEdits={setEdits} />
                )}
                {grouped.skills.length > 0 && (
                  <ClaimGroup title="Skills & tools" claims={grouped.skills} edits={edits} setEdits={setEdits} />
                )}
                {grouped.soft.length > 0 && (
                  <ClaimGroup title="Implied soft skills" claims={grouped.soft} edits={edits} setEdits={setEdits} />
                )}

                <div className="alert alert-info">
                  <strong>We don&apos;t verify employment.</strong> We help you practice backing up
                  these claims. Absence from your resume is not absence of ability — add anything
                  you want tested.
                </div>
              </div>

              <aside className="card claim-side" aria-label="Add unstated skills">
                <h3>Add a skill not on your resume</h3>
                <p>
                  Resumes are incomplete. Add a tool or capability you want to demonstrate, and it
                  joins the assessment without changing your resume.
                </p>
                <div className="add-skill">
                  <div className="add-skill-row">
                    <input
                      className="input"
                      value={addedInput}
                      onChange={(event) => setAddedInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          addSkill();
                        }
                      }}
                      placeholder="e.g. dbt, stakeholder mapping"
                      aria-label="Skill to add"
                    />
                    <button type="button" className="btn btn-outline btn-sm" onClick={addSkill}>
                      Add
                    </button>
                  </div>
                  <select
                    className="select"
                    value={addedKind}
                    onChange={(event) => setAddedKind(event.target.value as ClaimKind)}
                    aria-label="Claim type"
                  >
                    <option value="skill">Skill</option>
                    <option value="tool">Tool / technology</option>
                  </select>
                </div>

                {added.length > 0 && (
                  <div className="added-list">
                    {added.map((entry) => (
                      <span className="added-item" key={`${entry.kind}:${entry.label}`}>
                        {entry.label}
                        <button
                          type="button"
                          aria-label={`Remove ${entry.label}`}
                          onClick={() => setAdded(added.filter((item) => item !== entry))}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="divider" />
                <p className="tiny muted">
                  We never suggest adding experience, titles, metrics, or skills you have not
                  demonstrated. This list only controls what we test.
                </p>
              </aside>
            </div>

            <div className="wizard-actions">
              <button className="btn btn-ghost" type="button" onClick={() => setStep("upload")}>
                ← Use a different resume
              </button>
              <button
                className="btn btn-primary"
                type="button"
                onClick={handleConfirmClaims}
                disabled={busy || (activeCount === 0 && added.length === 0)}
              >
                {busy ? "Saving…" : "Confirm claims & choose role"}
                {!busy && <span aria-hidden="true">→</span>}
              </button>
            </div>
          </section>
        )}

        {step === "calibration" && (
          <section aria-labelledby="calibration-heading">
            <div className="card wizard-card">
              <h2 id="calibration-heading" style={{ fontSize: "1.5rem", marginBottom: 4 }}>
                What role are you actually interviewing for?
              </h2>
              <p className="muted small" style={{ marginBottom: 20 }}>
                Topic weights are locked to market signals. Your self-rating never changes them.
              </p>

              <div className="role-grid" role="radiogroup" aria-label="Target role">
                {ROLE_IDS.map((entry) => {
                  const selected = role === entry;
                  return (
                    <button
                      key={entry}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`role-card ${selected ? "selected" : ""}`}
                      onClick={() => {
                        setRole(entry);
                        setCompany("");
                      }}
                    >
                      <span className="role-check" aria-hidden="true">
                        ✓
                      </span>
                      <span className="role-icon" aria-hidden="true">
                        {ROLE_META[entry].icon}
                      </span>
                      <h3>{ROLE_META[entry].label}</h3>
                      <p>{ROLE_META[entry].tagline}</p>
                    </button>
                  );
                })}
              </div>

              <div className="setup-grid" style={{ marginTop: 24 }}>
                <div className="stack" style={{ gap: 20 }}>
                  <div className="field">
                    <span className="label" id="seniority-label">
                      Seniority band
                    </span>
                    <div className="segmented" role="radiogroup" aria-labelledby="seniority-label">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={seniority === "fresher"}
                        className={seniority === "fresher" ? "selected" : ""}
                        onClick={() => setSeniority("fresher")}
                      >
                        Fresher
                        <span>Target level 3 · application</span>
                      </button>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={seniority === "career-pivoter"}
                        className={seniority === "career-pivoter" ? "selected" : ""}
                        onClick={() => setSeniority("career-pivoter")}
                      >
                        Career Pivoter
                        <span>Target level 4 · reasoning on core topics</span>
                      </button>
                    </div>
                  </div>

                  <div className="field">
                    <label htmlFor="company">Optional company calibration</label>
                    <select
                      id="company"
                      className="select"
                      value={company}
                      onChange={(event) => setCompany(event.target.value)}
                      disabled={!role}
                    >
                      <option value="">No company — use role-level weights</option>
                      {role &&
                        companiesFor(role).map((entry) => (
                          <option key={entry.id} value={entry.name}>
                            {entry.name}
                          </option>
                        ))}
                    </select>
                    <p className="tiny muted">
                      Directional guidance from public interview patterns. Not insider knowledge or a
                      verbatim question bank.
                    </p>
                  </div>

                  <div className="alert alert-info">
                    <strong>Why weights don&apos;t move:</strong> each topic is 0.4 × curriculum share
                    + 0.6 × interview frequency. Company selection only applies a small directional
                    emphasis; the base signal stays locked.
                  </div>
                </div>

                <aside className="preview-card" aria-live="polite">
                  <h3>Top market-weighted topics</h3>
                  <p>
                    {role
                      ? company
                        ? `${ROLE_META[role].label} · ${company} emphasis applied`
                        : `${ROLE_META[role].label} · role-level weights`
                      : "Choose a role to preview its weighting."}
                  </p>
                  {preview.length === 0 && <p className="tiny muted">No role selected yet.</p>}
                  {preview.map((topic) => (
                    <div className="weight-row" key={topic.id}>
                      <div className="weight-row-label">
                        {topic.label}
                        <span>
                          0.4 × {Math.round(topic.curriculumShare * 100)}% + 0.6 ×{" "}
                          {Math.round(topic.frequencyShare * 100)}%
                        </span>
                        <div className="weight-bar">
                          <i style={{ width: `${Math.min(100, topic.effectiveWeight * 400)}%` }} />
                        </div>
                      </div>
                      <b>{(topic.effectiveWeight * 100).toFixed(1)}%</b>
                    </div>
                  ))}
                </aside>
              </div>

              <div className="wizard-actions">
                <button className="btn btn-ghost" type="button" onClick={() => setStep("claims")}>
                  ← Back to claims
                </button>
                <button className="btn btn-primary" type="button" onClick={handleStart} disabled={busy || !role}>
                  {busy ? "Setting up…" : "Start the objective check"}
                  {!busy && <span aria-hidden="true">→</span>}
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function ClaimGroup({
  title,
  claims,
  edits,
  setEdits,
}: {
  title: string;
  claims: Claim[];
  edits: Record<string, ClaimEdit>;
  setEdits: (next: Record<string, ClaimEdit>) => void;
}) {
  return (
    <section className="claim-group" aria-label={title}>
      <div className="claim-group-head">
        <h3>{title}</h3>
        <span className="tiny muted">{claims.length} found</span>
      </div>
      <div className="claim-list">
        {claims.map((claim) => {
          const edit = edits[claim.id] ?? { label: claim.label, detail: claim.detail, active: true };
          return (
            <div className={`claim-row ${edit.active ? "" : "inactive"}`} key={claim.id}>
              <input
                type="checkbox"
                checked={edit.active}
                onChange={(event) =>
                  setEdits({ ...edits, [claim.id]: { ...edit, active: event.target.checked } })
                }
                aria-label={`Include ${edit.label} in the assessment`}
              />
              <div className="claim-main">
                <input
                  className="claim-label"
                  value={edit.label}
                  onChange={(event) => setEdits({ ...edits, [claim.id]: { ...edit, label: event.target.value } })}
                  aria-label={`Edit claim label for ${claim.label}`}
                />
                {claim.sourceSnippet && (
                  <details className="why" style={{ marginTop: 4 }}>
                    <summary>Resume snippet</summary>
                    <p>{claim.sourceSnippet}</p>
                  </details>
                )}
              </div>
              <div className="claim-meta">
                <span className={`badge ${claim.confidence === "explicit" ? "badge-explicit" : "badge-implied"}`}>
                  {claim.confidence}
                </span>
                <span className="badge badge-neutral">
                  {claim.kind === "role" ? "role" : claim.kind === "project" ? "project" : claim.kind === "soft" ? "soft" : claim.kind}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
