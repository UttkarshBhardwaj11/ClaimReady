import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "ClaimReady — make your resume claims interview-ready",
  description:
    "ClaimReady stress-tests the claims on your resume against a real role: an objective diagnostic, an adaptive mock interview, evidence-backed scores, and a Top-3 prep plan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <div className="container">
            <Link className="brand" href="/" aria-label="ClaimReady home">
              <span className="brand-mark" aria-hidden="true" />
              <span className="brand-word">
                ClaimReady
                <small>Interview evidence lab</small>
              </span>
            </Link>
            <nav className="nav" aria-label="Primary">
              <Link className="nav-link hide-mobile" href="/#how">
                How it works
              </Link>
              <Link className="nav-link hide-mobile" href="/privacy">
                Privacy
              </Link>
              <Link className="btn btn-primary btn-sm" href="/start">
                Check my claims
              </Link>
            </nav>
          </div>
        </header>

        <main id="main">{children}</main>

        <footer className="site-footer">
          <div className="container">
            <div>
              <strong style={{ color: "var(--ink-2)" }}>ClaimReady</strong>
              <p style={{ marginTop: 4, maxWidth: 520 }}>
                A practice tool, not an employment or background verification service. We help you
                demonstrate the claims you already make — we never suggest inventing new ones.
              </p>
            </div>
            <div className="footer-links">
              <Link href="/privacy">Privacy &amp; data</Link>
              <Link href="/start">Start an assessment</Link>
              <span>Prototype · free to use</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
