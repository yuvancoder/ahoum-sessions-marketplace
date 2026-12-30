import { GoogleLogin } from "@react-oauth/google";
import { Github, Info, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { authApi } from "../api";
import { parseError } from "../api/client";
import Logo from "../components/Logo";
import { useAuth } from "../context/AuthContext";
import { useConfig } from "../context/ConfigContext";

export default function Login() {
  const { user, loginWithTokens, loading } = useAuth();
  const { config, loading: configLoading } = useConfig();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const next = params.get("next") || (location.state?.from ?? "/dashboard");
  const safeNext = next.startsWith("/") ? next : "/dashboard";

  useEffect(() => {
    if (!loading && user) navigate(safeNext, { replace: true });
  }, [user, loading, navigate, safeNext]);

  const onGoogleSuccess = async ({ credential }) => {
    setBusy(true);
    try {
      const { data } = await authApi.google(credential);
      await loginWithTokens(data);
      toast.success(`Welcome, ${data.user.display_name}!`);
      navigate(safeNext, { replace: true });
    } catch (err) {
      toast.error(parseError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const onGithub = async () => {
    setBusy(true);
    try {
      const { data } = await authApi.githubAuthorizeUrl(safeNext);
      window.location.assign(data.authorize_url);
    } catch (err) {
      toast.error(parseError(err).message);
      setBusy(false);
    }
  };

  const noneConfigured = !configLoading && config && !config.google_enabled && !config.github_enabled;

  return (
    <div className="container-page grid min-h-[70vh] place-items-center py-12">
      <div className="w-full max-w-md">
        <div className="card animate-fadeUp p-8 sm:p-10">
          <div className="flex justify-center"><Logo /></div>
          <h1 className="mt-8 text-center text-2xl font-semibold">Welcome back</h1>
          <p className="mt-2 text-center text-sm text-ink-muted">
            Sign in to book sessions, manage your profile and — if you're a guide — host your own sessions.
          </p>

          <div className="mt-8 space-y-3">
            {config?.google_enabled && (
              <div className="flex justify-center">
                <GoogleLogin
                  onSuccess={onGoogleSuccess}
                  onError={() => toast.error("Google sign-in was cancelled.")}
                  theme="filled_black"
                  shape="pill"
                  size="large"
                  width="330"
                  text="continue_with"
                />
              </div>
            )}
            {config?.github_enabled && (
              <button className="btn w-full bg-[#24292f] text-white hover:bg-[#1b1f23]" onClick={onGithub} disabled={busy}>
                <Github className="h-5 w-5" /> Continue with GitHub
              </button>
            )}
            {configLoading && (
              <div className="space-y-3">
                <div className="skeleton h-11 w-full !rounded-full" />
                <div className="skeleton h-11 w-full !rounded-full" />
              </div>
            )}
          </div>

          {noneConfigured && (
            <div className="mt-6 rounded-xl border border-saffron-100 bg-saffron-50 p-4 text-sm text-ink-soft">
              <p className="flex items-center gap-2 font-semibold"><Info className="h-4 w-4 text-saffron-600" /> OAuth is not configured yet</p>
              <p className="mt-1.5 leading-relaxed">
                Add <code className="rounded bg-white/10 px-1">GOOGLE_CLIENT_ID</code> and/or{" "}
                <code className="rounded bg-white/10 px-1">GITHUB_CLIENT_ID</code> +{" "}
                <code className="rounded bg-white/10 px-1">GITHUB_CLIENT_SECRET</code> to <code className="rounded bg-white/10 px-1">.env</code> and restart.
                See the README for step-by-step client setup.
              </p>
            </div>
          )}

          <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-ink-muted">
            <ShieldCheck className="h-3.5 w-3.5" /> We never see your password. Sessions are secured with JWT.
          </p>
        </div>
        <p className="mt-6 text-center text-sm text-ink-muted">
          <Link to="/" className="link">Browse sessions without signing in</Link>
        </p>
      </div>
    </div>
  );
}
