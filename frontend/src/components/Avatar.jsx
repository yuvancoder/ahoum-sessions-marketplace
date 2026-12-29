import { initials } from "../lib/format";

export default function Avatar({ src, name, size = 40, className = "" }) {
  const style = { width: size, height: size, fontSize: Math.max(11, size * 0.36) };
  if (src) {
    return (
      <img
        src={src}
        alt={name ? `${name}'s avatar` : "Avatar"}
        style={style}
        className={`shrink-0 rounded-full border border-sand-200 object-cover ${className}`}
        onError={(e) => (e.currentTarget.style.display = "none")}
      />
    );
  }
  return (
    <span
      style={style}
      className={`grid shrink-0 place-items-center rounded-full bg-plum-100 font-semibold text-plum-700 ${className}`}
      aria-hidden="true"
    >
      {initials(name) || "?"}
    </span>
  );
}
