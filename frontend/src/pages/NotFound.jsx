import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-16 text-center">
      <div>
        <p className="font-display text-7xl font-semibold text-sand-300">404</p>
        <h1 className="mt-2 text-2xl font-semibold">This path doesn't exist</h1>
        <p className="mt-2 text-sm text-ink-muted">Maybe it's time to return to the present moment.</p>
        <Link to="/" className="btn-primary mt-8">Back to sessions</Link>
      </div>
    </div>
  );
}
