import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { PageSpinner } from "./Skeletons";

/** Requires login (and optionally the creator role). Redirects keep the intended destination. */
export default function ProtectedRoute({ children, creatorOnly = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <PageSpinner label="Checking your session…" />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (creatorOnly && !user.is_creator) return <Navigate to="/dashboard?upgrade=1" replace />;
  return children;
}

export function FieldError({ errors, name }) {
  const err = errors?.[name];
  if (!err) return null;
  return <p className="mt-1.5 text-xs font-medium text-red-600">{Array.isArray(err) ? err.join(" ") : String(err)}</p>;
}
