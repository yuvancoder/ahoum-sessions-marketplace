import { useEffect, useRef } from "react";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import Logo from "../components/Logo";
import { PageSpinner } from "../components/Skeletons";
import { useAuth } from "../context/AuthContext";

/**
 * Landing page after the GitHub OAuth redirect: /auth/callback?access=…&refresh=…&next=…
 * (Google sign-in returns the ID token to the SPA directly and never lands here.)
 */
export default function AuthCallback() {
  const { loginWithTokens } = useAuth();
  const navigate = useNavigate();
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;
    const params = new URLSearchParams(window.location.search);
    const error = params.get("error");
    const access = params.get("access");
    const refresh = params.get("refresh");
    const next = params.get("next") || "";
    // Remove tokens from the address bar / history as soon as possible
    window.history.replaceState(null, "", "/auth/callback");

    if (error || !access || !refresh) {
      toast.error(error || "Sign-in failed. Please try again.");
      navigate("/login", { replace: true });
      return;
    }

    loginWithTokens({ access, refresh }).then((user) => {
      if (!user) {
        toast.error("Could not load your profile after sign-in.");
        navigate("/login", { replace: true });
        return;
      }
      toast.success(`Welcome, ${user.display_name}!`);
      navigate(next.startsWith("/") ? next : "/dashboard", { replace: true });
    });
  }, [loginWithTokens, navigate]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-sand-50">
      <Logo />
      <PageSpinner label="Completing sign-in…" />
    </div>
  );
}
