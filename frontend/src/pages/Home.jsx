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

function Hero() {
  const { user } = useAuth();
  return (
    <section className="relative isolate overflow-hidden">
      <img src="/hero.jpg" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/85 via-ink/60 to-ink/10" />
      <div className="container-page py-20 sm:py-28">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-medium text-sand-100 backdrop-blur">
          <span className="h-1.5 w-1.5 rounded-full bg-saffron-400" /> Spiritual wellbeing sessions, on your schedule
        </p>
        <h1 className="max-w-2xl text-4xl font-semibold leading-[1.08] text-sand-50 sm:text-6xl">
          Find a practice that brings you home.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-sand-100/90 sm:text-lg">
          Meditation, breathwork, sound healing, astrology and more. Book a session with a guide you trust and arrive exactly where you need to be.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a href="#sessions" className="btn-accent">
            Browse sessions <ArrowRight className="h-4 w-4" />
          </a>
          {!user && (
            <Link to="/login" className="btn border border-white/30 bg-white/10 text-sand-50 backdrop-blur hover:bg-white/20">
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
        <div className="card p-4 sm:p-5">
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
                className={`btn-ghost btn-sm ${filters.online ? "!border-ink !bg-ink !text-sand-50" : ""}`}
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
        active ? "border-ink bg-ink text-sand-50" : "border-sand-300 bg-white text-ink-soft hover:border-ink/30"
      }`}
    >
      {children}
      {typeof count === "number" && <span className={active ? "text-sand-200" : "text-ink-muted"}>· {count}</span>}
    </button>
  );
}
