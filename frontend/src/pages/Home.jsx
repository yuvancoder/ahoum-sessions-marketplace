import { ArrowRight, Search, SlidersHorizontal, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { sessionsApi } from "../api";
import { parseError } from "../api/client";
import SessionCard from "../components/SessionCard";
import { CardGridSkeleton } from "../components/Skeletons";
import { EmptyState, ErrorState } from "../components/States";
import { useAuth } from "../context/AuthContext";

const SORTS = [
  { value: "starts_at", label: "Starting soonest" },
  { value: "-starts_at", label: "Starting latest" },
  { value: "price", label: "Price: low to high" },
  { value: "-price", label: "Price: high to low" },
];

/** Gold line emblem (coiled kundalini) used in the hero. */
function Emblem() {
  return (
    <svg viewBox="0 0 64 64" className="h-16 w-16" fill="none" stroke="url(#g)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="64" y2="64">
          <stop offset="0" stopColor="#F1D89C" />
          <stop offset="1" stopColor="#C48F43" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="12" r="5" />
      <path d="M32 17c-12 6-16 18-4 22 10 3 18-4 10-9-6-4-16 1-12 9 4 8 20 6 22 16" />
      <path d="M14 56c8-6 28-6 36 0" />
    </svg>
  );
}

function Hero() {
  const { user } = useAuth();
  return (
    <section className="relative isolate overflow-hidden">
      <img src="/hero-dark.jpg" alt="" className="absolute inset-0 -z-10 h-full w-full scale-110 object-cover opacity-80" />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.25),rgba(10,9,7,0.9)_75%)]" />
      <div className="container-page flex flex-col items-center py-20 text-center sm:py-28">
        <div className="mb-10 grid h-36 w-36 place-items-center rounded-full border border-saffron-500/30 bg-[radial-gradient(circle,rgba(217,169,92,0.16),transparent_70%)] shadow-glow">
          <Emblem />
        </div>
        <p className="eyebrow mb-6">Your growth &amp; wellness companion</p>
        <h1 className="max-w-4xl text-5xl font-bold leading-[1.04] tracking-tight text-ink sm:text-7xl">
          Find clarity, then move forward <span className="text-gold">with intention.</span>
        </h1>
        <p className="mt-6 max-w-2xl text-base leading-relaxed text-ink-soft sm:text-lg">
          Meditation, breathwork, sound healing and astrology with guides you trust. Book a session and arrive exactly where you need to be.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <a href="#sessions" className="btn-accent h-14 rounded-full px-9 text-base">
            Get Started <ArrowRight className="h-4 w-4" />
          </a>
          {!user && (
            <Link to="/login" className="btn-ghost h-14 rounded-full px-7 text-base">
              Sign in to book
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState({ results: [], count: 0, next: null });
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [searchInput, setSearchInput] = useState(params.get("search") || "");
  const requestId = useRef(0);

  const filters = useMemo(
    () => ({
      search: params.get("search") || "",
      category: params.get("category") || "",
      online: params.get("online") === "1" ? "1" : "",
      ordering: params.get("ordering") || "starts_at",
    }),
    [params]
  );

  const updateFilter = useCallback(
    (key, value) => {
      const next = new URLSearchParams(params);
      if (value) next.set(key, value);
      else next.delete(key);
      setParams(next, { replace: true });
    },
    [params, setParams]
  );

  // Debounce search typing into the URL
  useEffect(() => {
    const t = setTimeout(() => searchInput !== filters.search && updateFilter("search", searchInput.trim()), 350);
    return () => clearTimeout(t);
  }, [searchInput, filters.search, updateFilter]);

  useEffect(() => {
    sessionsApi.categories().then(({ data }) => setCategories(data)).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setStatus("loading");
    try {
      const { data } = await sessionsApi.list({ ...filters, time: "upcoming" });
      if (id !== requestId.current) return;
      setData(data);
      setStatus("ready");
    } catch (err) {
      if (id !== requestId.current) return;
      setError(parseError(err).message);
      setStatus("error");
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      // The paginated "next" URL is absolute; strip the host to keep it on this origin/proxy
      const url = new URL(data.next);
      const { data: more } = await sessionsApi.list(Object.fromEntries(url.searchParams));
      setData((prev) => ({ ...more, results: [...prev.results, ...more.results] }));
    } catch (err) {
      setError(parseError(err).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const activeFilters = filters.search || filters.category || filters.online;

  return (
    <>
      <Hero />

      <section id="sessions" className="container-page -mt-10 scroll-mt-24">
        <div className="card p-4 sm:p-5 lg:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                className="input pl-10"
                placeholder="Search sound baths, breathwork, astrology…"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                aria-label="Search sessions"
              />
              {searchInput && (
                <button className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink" onClick={() => setSearchInput("")} aria-label="Clear search">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
            <div className="flex items-center gap-3">
              <button
                onClick={() => updateFilter("online", filters.online ? "" : "1")}
                className={`btn-ghost btn-sm ${filters.online ? "!border-saffron-500/70 !bg-saffron-500/15 !text-saffron-400" : ""}`}
                aria-pressed={Boolean(filters.online)}
              >
                Online only
              </button>
              <label className="relative inline-flex items-center">
                <SlidersHorizontal className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted" />
                <select
                  className="input !w-auto py-1.5 pl-8 pr-8 text-xs"
                  value={filters.ordering}
                  onChange={(e) => updateFilter("ordering", e.target.value)}
                  aria-label="Sort sessions"
                >
                  {SORTS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Chip active={!filters.category} onClick={() => updateFilter("category", "")}>
              All practices
            </Chip>
            {categories.map((c) => (
              <Chip key={c.value} active={filters.category === c.value} onClick={() => updateFilter("category", c.value)} count={c.count}>
                {c.label}
              </Chip>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page mt-10">
        <div className="mb-6 flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-semibold sm:text-3xl">Upcoming sessions</h2>
            {status === "ready" && (
              <p className="mt-1 text-sm text-ink-muted">
                {data.count} session{data.count === 1 ? "" : "s"}
                {activeFilters ? " match your filters" : " to choose from"}
              </p>
            )}
          </div>
          {activeFilters && (
            <button className="text-sm font-medium text-ink-muted hover:text-ink" onClick={() => { setSearchInput(""); setParams({}); }}>
              Reset filters
            </button>
          )}
        </div>

        {status === "loading" && <CardGridSkeleton />}
        {status === "error" && <ErrorState message={error} onRetry={load} />}
        {status === "ready" && data.results.length === 0 && (
          <EmptyState
            icon={Search}
            title="No sessions found"
            message={activeFilters ? "Try a different search or remove some filters." : "New sessions will appear here soon."}
            action={activeFilters && <button className="btn-ghost" onClick={() => { setSearchInput(""); setParams({}); }}>Clear filters</button>}
          />
        )}
        {status === "ready" && data.results.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.results.map((session, i) => (
              <div key={session.id} className="animate-fadeUp" style={{ animationDelay: `${Math.min(i, 6) * 40}ms` }}>
                <SessionCard session={session} />
              </div>
            ))}
          </div>
        )}
        {status === "ready" && data.next && (
          <div className="mt-10 text-center">
            <button className="btn-ghost" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? "Loading…" : "Load more sessions"}
            </button>
          </div>
        )}
      </section>
    </>
  );
}

function Chip({ active, onClick, children, count }) {
  return (
    <button
      onClick={onClick}
      className={`badge shrink-0 border px-3.5 py-1.5 text-[13px] transition ${
        active ? "border-saffron-500/70 bg-saffron-500/15 text-saffron-400" : "border-sand-300 bg-sand-100 text-ink-soft hover:border-saffron-500/50"
      }`}
    >
      {children}
      {typeof count === "number" && <span className={active ? "text-sand-200" : "text-ink-muted"}>· {count}</span>}
    </button>
  );
}
