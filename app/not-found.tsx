import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container empty-state">
      <span className="eyebrow">404</span>
      <h1>That page is not here.</h1>
      <p>The session may have expired, been deleted, or never existed.</p>
      <div className="row" style={{ justifyContent: "center" }}>
        <Link className="btn btn-primary" href="/start">
          Start a new assessment
        </Link>
        <Link className="btn btn-outline" href="/">
          Back home
        </Link>
      </div>
    </div>
  );
}
