import { BarChart3, CalendarPlus, IndianRupee, ListChecks, Pencil, Plus, SquarePen, Trash2, Users, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { creatorApi, sessionsApi } from "../api";
import { parseError } from "../api/client";
import Avatar from "../components/Avatar";
import ConfirmDialog from "../components/ConfirmDialog";
import { EmptyState, ErrorState } from "../components/States";
import { useAuth } from "../context/AuthContext";
import { useConfig } from "../context/ConfigContext";
import { formatDateTime, formatPrice, relativeTime } from "../lib/format";

export default function CreatorDashboard() {
  const { user } = useAuth();
  const { config } = useConfig();
  const [tab, setTab] = useState("sessions");
  const [overview, setOverview] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [toCancel, setToCancel] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [viewing, setViewing] = useState(null);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const [ov, ss] = await Promise.all([creatorApi.overview(), sessionsApi.list({ mine: 1, time: "all" })]);
      setOverview(ov.data);
      setSessions(ss.data.results);
      setStatus("ready");
    } catch (err) {
      setError(parseError(err).message);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const doCancel = async () => {
    setCancelling(true);
    try {
      await sessionsApi.remove(toCancel.id);
      toast.success("Session cancelled");
      setToCancel(null);
      load();
    } catch (err) {
      toast.error(parseError(err).message);
    } finally {
      setCancelling(false);
    }
  };

  if (status === "error") return <div className="container-page mt-16"><ErrorState message={error} onRetry={load} /></div>;

  const stats = overview?.stats;
  const currency = config?.currency;

  return (
    <div className="container-page pt-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-saffron-600">Creator studio</p>
          <h1 className="mt-1 text-2xl font-semibold sm:text-3xl">Hello {user.display_name}, here's how your sessions are doing</h1>
        </div>
        <Link to="/creator/sessions/new" className="btn-primary"><Plus className="h-4 w-4" /> New session</Link>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={CalendarPlus} label="Upcoming sessions" value={stats?.upcoming_sessions} hint={`${stats?.total_sessions ?? "–"} total`} />
        <StatCard icon={ListChecks} label="Confirmed bookings" value={stats?.total_bookings} hint={`${stats?.upcoming_bookings ?? "–"} upcoming`} />
        <StatCard icon={Users} label="Unique attendees" value={stats?.unique_attendees} />
        <StatCard icon={IndianRupee} label="Revenue" value={stats ? formatPrice(stats.revenue, currency) : undefined} accent />
      </div>

      <div className="mt-10 flex gap-2 border-b border-sand-200">
        {[
          ["sessions", "My sessions", SquarePen],
          ["bookings", "Bookings overview", BarChart3],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium ${tab === key ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink"}`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {status === "loading" && <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-16 w-full" />)}</div>}
        {status === "ready" && tab === "sessions" && (
          <SessionsTable sessions={sessions} onView={setViewing} onCancel={setToCancel} />
        )}
        {status === "ready" && tab === "bookings" && <BookingsTable bookings={overview.recent_bookings} currency={currency} />}
      </div>

      <ConfirmDialog
        open={Boolean(toCancel)}
        title="Cancel this session?"
        message={toCancel ? `“${toCancel.title}” will be hidden from the catalog. Existing bookings are kept for your records.` : ""}
        confirmLabel="Cancel session"
        cancelLabel="Keep it"
        danger
        loading={cancelling}
        onConfirm={doCancel}
        onClose={() => setToCancel(null)}
      />
      {viewing && <SessionBookingsModal session={viewing} onClose={() => setViewing(null)} currency={currency} />}
    </div>
  );
}

function StatCard({ icon: Icon, label, value, hint, accent }) {
  return (
    <div className={`card p-5 ${accent ? "bg-ink text-sand-50" : ""}`}>
      <div className="flex items-center justify-between">
        <span className={`text-xs font-semibold uppercase tracking-wider ${accent ? "text-sand-200" : "text-ink-muted"}`}>{label}</span>
        <Icon className={`h-4 w-4 ${accent ? "text-saffron-400" : "text-ink-muted"}`} />
      </div>
      {value === undefined ? <div className="skeleton mt-3 h-8 w-20 bg-white/20" /> : <p className="mt-2 font-display text-3xl font-semibold">{value}</p>}
      {hint && <p className={`mt-1 text-xs ${accent ? "text-sand-200" : "text-ink-muted"}`}>{hint}</p>}
    </div>
  );
}

function SessionsTable({ sessions, onView, onCancel }) {
  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={CalendarPlus}
        title="No sessions yet"
        message="Publish your first session and it will appear in the public catalog."
        action={<Link to="/creator/sessions/new" className="btn-primary">Create a session</Link>}
      />
    );
  }
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b border-sand-200 text-left text-xs uppercase tracking-wider text-ink-muted">
            <th className="px-5 py-3 font-semibold">Session</th>
            <th className="px-5 py-3 font-semibold">When</th>
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3 font-semibold">Booked</th>
            <th className="px-5 py-3 font-semibold">Revenue</th>
            <th className="px-5 py-3 text-right font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => (
            <tr key={s.id} className="border-b border-sand-100 last:border-0 hover:bg-sand-50/60">
              <td className="max-w-[260px] px-5 py-4">
                <Link to={`/sessions/${s.id}`} className="block truncate font-semibold hover:underline">{s.title}</Link>
                <span className="text-xs text-ink-muted">{s.category_display} · {formatPrice(s.price)}</span>
              </td>
              <td className="whitespace-nowrap px-5 py-4 text-ink-soft">{formatDateTime(s.starts_at)}</td>
              <td className="px-5 py-4"><StatusPill session={s} /></td>
              <td className="px-5 py-4">
                <span className="font-medium">{s.seats_taken}</span>
                <span className="text-ink-muted"> / {s.capacity}</span>
              </td>
              <td className="px-5 py-4 font-medium">{formatPrice(s.revenue)}</td>
              <td className="px-5 py-4">
                <div className="flex justify-end gap-1.5">
                  <button className="btn-ghost btn-sm" onClick={() => onView(s)}>Bookings</button>
                  <Link to={`/creator/sessions/${s.id}/edit`} className="btn-ghost btn-sm" aria-label="Edit"><Pencil className="h-3.5 w-3.5" /></Link>
                  {s.status !== "cancelled" && !s.is_past && (
                    <button className="btn-danger btn-sm" onClick={() => onCancel(s)} aria-label="Cancel session"><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusPill({ session }) {
  if (session.status === "cancelled") return <span className="badge bg-red-50 text-red-700">Cancelled</span>;
  if (session.status === "draft") return <span className="badge bg-sand-100 text-ink-muted">Draft</span>;
  if (session.is_past) return <span className="badge bg-sand-100 text-ink-muted">Past</span>;
  if (session.is_sold_out) return <span className="badge bg-plum-100 text-plum-700">Sold out</span>;
  return <span className="badge bg-sage-100 text-sage-700">Live</span>;
}

function BookingsTable({ bookings, currency }) {
  if (bookings.length === 0) {
    return <EmptyState icon={BarChart3} title="No bookings yet" message="Once people book your sessions, they will show up here." />;
  }
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-sand-200 text-left text-xs uppercase tracking-wider text-ink-muted">
            <th className="px-5 py-3 font-semibold">Attendee</th>
            <th className="px-5 py-3 font-semibold">Session</th>
            <th className="px-5 py-3 font-semibold">Status</th>
            <th className="px-5 py-3 font-semibold">Amount</th>
            <th className="px-5 py-3 font-semibold">Booked</th>
          </tr>
        </thead>
        <tbody>
          {bookings.map((b) => (
            <tr key={b.id} className="border-b border-sand-100 last:border-0">
              <td className="px-5 py-4">
                <div className="flex items-center gap-3">
                  <Avatar src={b.user.avatar_url} name={b.user.display_name} size={32} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{b.user.display_name}</p>
                    <p className="truncate text-xs text-ink-muted">{b.user.email}</p>
                  </div>
                </div>
              </td>
              <td className="max-w-[220px] px-5 py-4">
                <p className="truncate font-medium">{b.session_title}</p>
                <p className="text-xs text-ink-muted">{formatDateTime(b.session_starts_at)}</p>
              </td>
              <td className="px-5 py-4"><span className={`badge ${b.status === "confirmed" ? "bg-sage-100 text-sage-700" : "bg-sand-100 text-ink-muted"}`}>{b.status}</span></td>
              <td className="px-5 py-4 font-medium">{formatPrice(b.amount_paid, currency)}</td>
              <td className="px-5 py-4 text-ink-muted">{relativeTime(b.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-5 py-3 text-xs text-ink-muted">Showing the 10 most recent confirmed bookings.</p>
    </div>
  );
}

function SessionBookingsModal({ session, onClose, currency }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    creatorApi.sessionBookings(session.id).then((r) => setData(r.data)).catch((err) => setError(parseError(err).message));
  }, [session.id]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-4 backdrop-blur-sm sm:items-center" onClick={onClose} role="dialog" aria-modal="true">
      <div className="card flex max-h-[80vh] w-full max-w-2xl animate-fadeUp flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b border-sand-200 p-5">
          <div>
            <h3 className="text-lg font-semibold">{session.title}</h3>
            {data && <p className="text-sm text-ink-muted">{data.session.seats_taken} of {data.session.capacity} seats booked</p>}
          </div>
          <button className="grid h-9 w-9 place-items-center rounded-full hover:bg-sand-100" onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto p-5">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {!data && !error && <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}
          {data && data.results.length === 0 && <p className="py-8 text-center text-sm text-ink-muted">No bookings yet.</p>}
          {data && data.results.length > 0 && (
            <ul className="divide-y divide-sand-100">
              {data.results.map((b) => (
                <li key={b.id} className="flex items-center gap-3 py-3">
                  <Avatar src={b.user.avatar_url} name={b.user.display_name} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{b.user.display_name}</p>
                    <p className="truncate text-xs text-ink-muted">{b.user.email} · {relativeTime(b.created_at)}</p>
                  </div>
                  <span className={`badge ${b.status === "confirmed" ? "bg-sage-100 text-sage-700" : b.status === "pending" ? "bg-saffron-50 text-saffron-600" : "bg-sand-100 text-ink-muted"}`}>{b.status}</span>
                  <span className="text-sm font-medium">{formatPrice(b.amount_paid, currency)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
