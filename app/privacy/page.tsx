import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy & data — ClaimReady",
};

export default function PrivacyPage() {
  return (
    <div className="container" style={{ maxWidth: 820, paddingTop: 40 }}>
      <span className="eyebrow">Privacy &amp; data handling</span>
      <h1 style={{ fontSize: "clamp(2rem, 4vw, 3rem)", margin: "12px 0 16px" }}>
        Your career history is sensitive. Treat it that way.
      </h1>
      <p className="muted" style={{ fontSize: "1.02rem", maxWidth: 680 }}>
        ClaimReady is a free prototype. It exists to test one loop: diagnose the claims on your
        resume, coach the gaps, and reassess. It is not an employment verification service.
      </p>

      <div className="card" style={{ padding: 26, marginTop: 28 }}>
        <h2 style={{ fontSize: "1.3rem", marginBottom: 10 }}>What we store</h2>
        <ul className="stack" style={{ gap: 10, color: "var(--ink-2)", fontSize: "0.94rem" }}>
          <li>• The resume text you upload or paste, plus a PII-redacted copy used for AI calls.</li>
          <li>• The claims extracted from it and any skills you add yourself.</li>
          <li>• Your diagnostic answers, interview turns, scores, and score flags.</li>
          <li>• Product analytics events (for example: diagnostic completed, turn submitted).</li>
        </ul>

        <h2 style={{ fontSize: "1.3rem", margin: "24px 0 10px" }}>What we strip</h2>
        <p style={{ color: "var(--ink-2)", fontSize: "0.94rem" }}>
          Before resume text is sent to an LLM provider, we redact names, email addresses, phone
          numbers, links, and street addresses. The redacted copy is what the model sees. The raw
          text stays in the database only so you can review your own claims and report.
        </p>

        <h2 style={{ fontSize: "1.3rem", margin: "24px 0 10px" }}>Deletion</h2>
        <p style={{ color: "var(--ink-2)", fontSize: "0.94rem" }}>
          Session settings include a one-click <strong>Delete all my data</strong> action. It performs
          a cascading hard delete across your resume, claims, assessments, diagnostic responses,
          interview turns, topic scores, flags, and analytics events. There is no soft-delete window
          and no backup copy surfaced in the product. Production is also configured to purge resume
          text after 90 days of inactivity.
        </p>

        <h2 style={{ fontSize: "1.3rem", margin: "24px 0 10px" }}>Your controls</h2>
        <p style={{ color: "var(--ink-2)", fontSize: "0.94rem" }}>
          You can opt out of anonymized prototype analytics at upload time without losing access.
          You can save a private magic link to return for reassessment, or delete the session and
          invalidate that link.
        </p>

        <h2 style={{ fontSize: "1.3rem", margin: "24px 0 10px" }}>What we do not do</h2>
        <p style={{ color: "var(--ink-2)", fontSize: "0.94rem" }}>
          We do not sell data, run background checks, make hiring decisions, or suggest adding
          experience, skills, metrics, or titles that you did not demonstrate. AI scoring is
          fallible; every score can be flagged for review, and every score links to its evidence.
        </p>
      </div>

      <div className="row" style={{ marginTop: 24 }}>
        <Link className="btn btn-primary" href="/start">
          Start an assessment
        </Link>
        <Link className="btn btn-ghost" href="/">
          Back home
        </Link>
      </div>
    </div>
  );
}
