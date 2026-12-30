import { Link } from "react-router-dom";

/** Ahoum wordmark: gold handwritten script, matching the brand logo. */
export default function Logo({ className = "" }) {
  return (
    <Link to="/" className={`group flex items-center ${className}`} aria-label="Ahoum home">
      <span className="font-script text-[2.1rem] leading-none text-gold transition group-hover:brightness-110" style={{ transform: "rotate(-2deg)" }}>
        ahoum.
      </span>
    </Link>
  );
}
