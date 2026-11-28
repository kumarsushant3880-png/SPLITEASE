import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <section className="not-found">
      <span className="eyebrow">Page not found</span>
      <h1>That page is not here yet.</h1>
      <p className="hero-copy">Return to the SplitEase project foundation.</p>
      <Link className="status-pill" to="/">Go to home</Link>
    </section>
  );
}
