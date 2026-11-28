export default function LoadingSkeleton({ rows = 3, label = 'Loading content' }) {
  return <div className="skeleton-stack" role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, index) => <span className="skeleton-line" key={index} />)}
    <span className="sr-only">{label}…</span>
  </div>;
}
