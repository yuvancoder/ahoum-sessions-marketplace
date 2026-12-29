import { Link } from "react-router-dom";

export default function Logo({ className = "" }) {
  return (
    <Link to="/" className={`group flex items-center gap-2.5 ${className}`} aria-label="Ahoum home">
      <span className="relative grid h-9 w-9 place-items-center rounded-full bg-ink">
        <span className="h-4 w-4 rounded-full border-2 border-saffron-400" />
        <span className="absolute h-1.5 w-1.5 rounded-full bg-saffron-400" />
      </span>
      <span className="font-display text-xl font-semibold tracking-tight text-ink">
        ahoum<span className="text-saffron-500">.</span>
      </span>
    </Link>
  );
}
