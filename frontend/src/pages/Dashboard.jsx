import { CalendarHeart, Camera, CheckCircle2, History, Sparkles, Ticket } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { authApi, bookingsApi } from "../api";
import { parseError } from "../api/client";
import Avatar from "../components/Avatar";
import ConfirmDialog from "../components/ConfirmDialog";
import { FieldError } from "../components/ProtectedRoute";
import { Cover } from "../components/SessionCard";
import { Spinner } from "../components/Skeletons";
import { EmptyState, ErrorState } from "../components/States";
import { useAuth } from "../context/AuthContext";
import { formatDateTime, formatPrice, relativeTime } from "../lib/format";

export default function Dashboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "profile" ? "profile" : "bookings";

  return (
    <div className="container-page pt-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <Avatar src={user.avatar_url} name={user.display_name} size={56} />
          <div>
            <h1 className="text-2xl font-semibold sm:text-3xl">Namaste, {user.display_name}</h1>
            <p className="text-sm text-ink-muted">Your bookings and profile in one place.</p>
          </div>
        </div>
        {user.is_creator && (
          <Link to="/creator" className="btn-ghost">Open creator studio</Link>
        )}
      </div>

      <div className="mt-8 inline-flex rounded-full border border-sand-200 bg-sand-100 p-1">
        {[
          ["bookings", "My bookings", Ticket],
          ["profile", "Profile", Camera],
        ].map(([key, label, Icon]) => (
          <button
            key={key}
            onClick={() => setParams(key === "bookings" ? {} : { tab: key }, { replace: true })}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${tab === key ? "bg-ink text-sand-50" : "text-ink-muted hover:text-ink"}`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      <div className="mt-8">{tab === "profile" ? <ProfileSection /> : <BookingsSection />}</div>
    </div>
  );
}

function BookingsSection() {
  const [scope, setScope] = useState("active");
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const { data } = await bookingsApi.list(scope);
      setItems(data.results);
      setStatus("ready");
    } catch (err) {
      setError(parseError(err).message);
      setStatus("error");
    }
  }, [scope]);

  useEffect(() => {
    load();
  }, [load]);

  const doCancel = async () => {
    setCancelling(true);
    try {
      await bookingsApi.cancel(confirm.id);
      toast.success("Booking cancelled");
      setConfirm(null);
      load();
    } catch (err) {
      toast.error(parseError(err).message);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <section>
      <div className="mb-5 flex gap-2">
        {[
          ["active", "Active"],
          ["past", "Past & cancelled"],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setScope(key)}
            className={`badge border px-3.5 py-1.5 text-[13px] ${scope === key ? "border-saffron-500/70 bg-saffron-500/15 text-saffron-400" : "border-sand-300 bg-sand-100 text-ink-soft hover:border-saffron-500/50"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {status === "loading" && (
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-28 w-full" />)}</div>
      )}
      {status === "error" && <ErrorState message={error} onRetry={load} />}
      {status === "ready" && items.length === 0 && (
        scope === "active" ? (
          <EmptyState
            icon={CalendarHeart}
            title="No upcoming bookings"
            message="Find a practice that calls you and reserve your spot."
            action={<Link to="/" className="btn-primary">Explore sessions</Link>}
          />
        ) : (
          <EmptyState icon={History} title="Nothing here yet" message="Past and cancelled bookings will show up here." />
        )
      )}
      {status === "ready" && items.length > 0 && (
        <ul className="space-y-3">
          {items.map((b) => (
            <li key={b.id} className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
              <Link to={`/sessions/${b.session.id}`} className="block w-full overflow-hidden rounded-xl sm:w-44">
                <Cover session={b.session} className="h-28" showBadge={false} />
              </Link>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge booking={b} />
                  <span className="text-xs text-ink-muted">{b.session.category_display}</span>
                </div>
                <Link to={`/sessions/${b.session.id}`} className="mt-1 block truncate text-base font-semibold hover:underline">
                  {b.session.title}
                </Link>
                <p className="mt-1 text-sm text-ink-muted">
                  {formatDateTime(b.session.starts_at)} · by {b.session.creator.display_name}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted/80">
                  Booked {relativeTime(b.created_at)} · {formatPrice(b.amount_paid)}
                </p>
              </div>
              {b.status === "confirmed" && !b.is_past && (
                <button className="btn-ghost btn-sm self-start sm:self-center" onClick={() => setConfirm(b)}>
                  Cancel booking
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Cancel this booking?"
        message={confirm ? `Your spot for “${confirm.session.title}” will be released for others.` : ""}
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        danger
        loading={cancelling}
        onConfirm={doCancel}
        onClose={() => setConfirm(null)}
      />
    </section>
  );
}

function StatusBadge({ booking }) {
  if (booking.status === "confirmed" && !booking.is_past) return <span className="badge bg-sage-100 text-sage-700"><CheckCircle2 className="h-3.5 w-3.5" /> Confirmed</span>;
  if (booking.status === "pending") return <span className="badge bg-saffron-50 text-saffron-600">Awaiting payment</span>;
  if (booking.status === "cancelled") return <span className="badge bg-sand-100 text-ink-muted">Cancelled</span>;
  return <span className="badge bg-sand-100 text-ink-muted">Completed</span>;
}

function ProfileSection() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fileRef = useRef(null);
  const [form, setForm] = useState({ name: user.name || "", bio: user.bio || "" });
  const [avatarFile, setAvatarFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [upgrading, setUpgrading] = useState(false);

  useEffect(() => {
    if (params.get("upgrade") === "1" && !user.is_creator) {
      document.getElementById("become-creator")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [params, user.is_creator]);

  const onPick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Avatar must be smaller than 5 MB.");
      e.target.value = "";
      return;
    }
    setAvatarFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const fd = new FormData();
      fd.append("name", form.name);
      fd.append("bio", form.bio);
      if (avatarFile) fd.append("avatar", avatarFile);
      const { data } = await authApi.updateProfile(fd);
      setUser(data);
      setAvatarFile(null);
      toast.success("Profile saved");
    } catch (err) {
      const { message, fields } = parseError(err);
      setErrors(fields || {});
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const becomeCreator = async () => {
    setUpgrading(true);
    try {
      const { data } = await authApi.becomeCreator();
      setUser(data);
      toast.success("You're now a creator! Start by creating your first session.");
      navigate("/creator/sessions/new");
    } catch (err) {
      toast.error(parseError(err).message);
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <form className="card p-6 sm:p-8" onSubmit={onSubmit} noValidate>
        <h2 className="text-xl font-semibold">Profile details</h2>
        <p className="mt-1 text-sm text-ink-muted">This is how you appear to other people on Ahoum.</p>

        <div className="mt-6 flex items-center gap-5">
          <div className="relative">
            <Avatar src={preview || user.avatar_url} name={form.name || user.display_name} size={84} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute -bottom-1 -right-1 grid h-8 w-8 place-items-center rounded-full border border-sand-200 bg-sand-50 shadow-soft hover:bg-sand-100"
              aria-label="Change avatar"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={onPick} />
          </div>
          <div className="text-sm">
            <p className="font-medium">{avatarFile ? avatarFile.name : "Avatar"}</p>
            <p className="text-xs text-ink-muted">PNG, JPG, WEBP or GIF · up to 5 MB · stored on MinIO (S3)</p>
            <FieldError errors={errors} name="avatar" />
          </div>
        </div>

        <div className="mt-8 grid gap-5">
          <label className="block">
            <span className="label">Full name</span>
            <input className="input" value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" />
            <FieldError errors={errors} name="name" />
          </label>
          <label className="block">
            <span className="label">Bio</span>
            <textarea
              className="input min-h-[96px] resize-y"
              value={form.bio}
              maxLength={500}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder="A short line about you"
            />
            <div className="mt-1 flex justify-between text-xs text-ink-muted"><FieldError errors={errors} name="bio" /><span>{form.bio.length}/500</span></div>
          </label>
          <label className="block">
            <span className="label">Email</span>
            <input className="input bg-sand-50" value={user.email} disabled />
            <p className="mt-1 text-xs text-ink-muted">Signed in with {user.oauth_provider === "password" ? "email" : user.oauth_provider}.</p>
          </label>
        </div>

        <div className="mt-8 flex justify-end">
          <button className="btn-primary" disabled={saving}>
            {saving && <Spinner />} Save changes
          </button>
        </div>
      </form>

      {user.is_creator ? (
        <div className="card h-fit p-6">
          <span className="badge bg-saffron-50 text-saffron-600">Creator</span>
          <h3 className="mt-3 text-lg font-semibold">You're a guide on Ahoum</h3>
          <p className="mt-2 text-sm text-ink-muted">Create sessions, track bookings and revenue from your creator studio.</p>
          <Link to="/creator" className="btn-primary mt-5 w-full">Go to creator studio</Link>
        </div>
      ) : (
        <div id="become-creator" className="card h-fit border-saffron-100 bg-gradient-to-br from-saffron-50 to-white p-6">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-ink text-saffron-400"><Sparkles className="h-5 w-5" /></span>
          <h3 className="mt-4 text-lg font-semibold">Become a creator</h3>
          <p className="mt-2 text-sm text-ink-muted">
            Share your practice with the community. Creators can publish sessions, set prices and see who is coming.
          </p>
          <button className="btn-primary mt-5 w-full" onClick={becomeCreator} disabled={upgrading}>
            {upgrading && <Spinner />} Upgrade my account
          </button>
        </div>
      )}
    </div>
  );
}
