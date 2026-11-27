import Link from "next/link";
import { getLatestAssessment } from "@/lib/assessment";
import { getCurrentSession } from "@/lib/auth";
import { ROLE_META, ROLE_IDS, topicsFor } from "@/lib/catalog";
import type { Session } from "@/lib/types";

export const dynamic = "force-dynamic";

async function loadSession(): Promise<{ session: Session | null; href: string | null }> {
  try {
    const session = await getCurrentSession();
    if (!session) return { session: null, href: null };
    const latest = await getLatestAssessment(session.id);
    if (!latest) return { session, href: "/start" };
    return {
      session,
      href: latest.status === "complete" ? `/report/${latest.id}` : `/assessment/${latest.id}`,
    };
  } catch {
    return { session: null, href: null };
  }
}

export default async function HomePage() {
  const { session, href } = await loadSession();

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">Interview readiness, evidence first</span>
            <h1>
              Your resume makes claims.
              <br />
              Let&apos;s find out <em>which ones hold up.</em>
            </h1>
            <p className="hero-sub">
              ClaimReady runs a role-weighted diagnostic and an adaptive mock interview, then shows
              you the exact transcript evidence behind every score — and the three things worth
              practicing next.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-primary btn-lg" href={href ?? "/start"}>
                {session ? "Continue your assessment" : "Check my resume claims"}
                <span aria-hidden="true">→</span>
              </Link>
              <Link className="btn btn-outline btn-lg" href="#how">
                See how it works
              </Link>
            </div>
            <div className="hero-trust">
              <span>No sign-up</span>
              <span>Free prototype</span>
              <span>Delete your data anytime</span>
            </div>
          </div>

          <div className="hero-card" aria-label="Example readiness report preview">
            <div className="hero-card-top">
              <span className="hero-card-kicker">Readiness report · Data Analyst</span>
              <span className="badge badge-green">Evidence linked</span>
            </div>
            <div className="hero-score-row">
              <div className="score-ring" style={{ ["--score" as string]: 68 }}>
                <div className="score-ring-inner">
                  <strong>68</strong>
                  <small>of 100</small>
                </div>
              </div>
              <div className="hero-card-copy">
                <strong>Application-level evidence in 4 of 6 topics</strong>
                <span>Weighted by 0.4 curriculum + 0.6 interview frequency.</span>
              </div>
            </div>
            <div className="mini-topics" aria-hidden="true">
              <div className="mini-topic">
                <span>SQL &amp; Query Design</span>
                <div className="mini-track">
                  <div className="mini-fill" style={{ width: "82%" }} />
                </div>
              </div>
              <div className="mini-topic">
                <span>Statistics &amp; Experimentation</span>
                <div className="mini-track">
                  <div className="mini-fill coral" style={{ width: "38%" }} />
                </div>
              </div>
              <div className="mini-topic">
                <span>Data Modeling</span>
                <div className="mini-track">
                  <div className="mini-fill gold" style={{ width: "56%" }} />
                </div>
              </div>
            </div>
            <div className="hero-card-foot">
              <span className="pulse-dot" aria-hidden="true" />
              Critical gap found: Statistics × 0.17 weight
            </div>
          </div>
        </div>
      </section>

      <section className="section" id="how">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">The loop</span>
            <h2>From resume claims to a plan you can act on.</h2>
            <p>
              Not another random question bank. Every prompt is anchored to something you claimed,
              and every score links back to the words you actually said.
            </p>
          </div>
          <div className="steps">
            <article className="step-card">
              <span className="step-num">01</span>
              <h3>Upload &amp; parse</h3>
              <p>PDF or DOCX up to 5 MB. Name, email, phone, and address are stripped before any AI call.</p>
            </article>
            <article className="step-card">
              <span className="step-num">02</span>
              <h3>Confirm claims</h3>
              <p>See what the system thinks you claim, edit context, remove old history, or add skills the resume leaves out.</p>
            </article>
            <article className="step-card">
              <span className="step-num">03</span>
              <h3>Diagnostic + interview</h3>
              <p>A short scenario test baselines recognition and concept. The adaptive interview spends its time where the evidence is thin.</p>
            </article>
            <article className="step-card">
              <span className="step-num">04</span>
              <h3>Gaps &amp; prep</h3>
              <p>A 2×2 SWOT, verbatim evidence for every score, and a Top-3 plan ranked by weight × gap.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">Built on four principles</span>
            <h2>Honest about what a prototype can know.</h2>
          </div>
          <div className="principles">
            <article className="principle">
              <span className="principle-tag">01 · Claims, not truth</span>
              <h3>We test claims, not your employment history.</h3>
              <p>
                ClaimReady never verifies a job or calls a reference. It helps you practice backing
                up what you already say about your work.
              </p>
            </article>
            <article className="principle">
              <span className="principle-tag">02 · Coach, not examiner</span>
              <h3>Supportive by design.</h3>
              <p>
                Strong answers move on quickly. Gaps are framed as the next build, never as a
                verdict. “Not sure / skip” is always allowed.
              </p>
            </article>
            <article className="principle">
              <span className="principle-tag">03 · Knowledge ≠ competency</span>
              <h3>Recognition is level 1, not the finish line.</h3>
              <p>
                The objective check separates definitions from application. The interview probes
                trade-offs, failure modes, and depth.
              </p>
            </article>
            <article className="principle">
              <span className="principle-tag">04 · Evidence for every score</span>
              <h3>Click any score. See the words.</h3>
              <p>
                Every topic and soft-skill rating links to a verbatim transcript quote or an
                objective item. Quotes are substring-verified before they render.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <span className="eyebrow">v1 role catalog</span>
            <h2>Three roles, weighted from real interview patterns.</h2>
            <p>
              Weights are locked to market signals, never to your self-rating: 0.4 × curriculum share
              + 0.6 × interview-question frequency.
            </p>
          </div>
          <div className="role-strip">
            {ROLE_IDS.map((role) => {
              const meta = ROLE_META[role];
              const top = [...topicsFor(role)].sort((a, b) => b.weight - a.weight).slice(0, 3);
              return (
                <article className="role-mini" key={role}>
                  <div className="role-mini-head">
                    <span className="role-icon" aria-hidden="true">
                      {meta.icon}
                    </span>
                    <h3>{meta.label}</h3>
                  </div>
                  <p>{meta.tagline}</p>
                  <div className="row" style={{ gap: 6 }}>
                    {top.map((topic) => (
                      <span className="badge badge-neutral" key={topic.id}>
                        {topic.label}
                      </span>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cta-band">
            <div>
              <h2>Find your three highest-leverage gaps before the interview does.</h2>
              <p>
                25–30 minutes for the baseline, 10 minutes to reassess. No account, no payment, no
                resume inflation.
              </p>
            </div>
            <Link className="btn btn-coral btn-lg" href="/start">
              Start free
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
