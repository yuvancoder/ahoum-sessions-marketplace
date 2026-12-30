import { ArrowLeft, CalendarDays, CheckCircle2, Clock, CreditCard, Globe, MapPin, Pencil, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate, useParams } from "react-router-dom";
import { bookingsApi, sessionsApi } from "../api";
import { parseError } from "../api/client";
import Avatar from "../components/Avatar";
import { Cover } from "../components/SessionCard";
import { PageSpinner, Spinner } from "../components/Skeletons";
import { ErrorState } from "../components/States";
import { useAuth } from "../context/AuthContext";
import { useConfig } from "../context/ConfigContext";
import { formatDuration, formatFullDateTime, formatPrice } from "../lib/format";
import { openRazorpayCheckout } from "../lib/razorpay";

const PENDING_BOOKING_KEY = "ahoum.pendingBookingId";

export default function SessionDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { config } = useConfig();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [booking, setBooking] = useState(false);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const { data } = await sessionsApi.get(id);
      setSession(data);
      setStatus("ready");
    } catch (err) {
      const { message } = parseError(err);
      setError(err?.response?.status === 404 ? "This session does not exist or has been removed." : message);
      setStatus("error");
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const onBook = async () => {
    if (!user) return navigate(`/login?next=${encodeURIComponent(`/sessions/${id}`)}`);
    setBooking(true);
    try {
      const { data } = await bookingsApi.create(session.id);
      if (data.requires_payment && data.payment?.provider === "razorpay") {
        sessionStorage.setItem(PENDING_BOOKING_KEY, data.booking.id);
        openRazorpayCheckout(data.payment, session, user, {
          onSuccess: async (response) => {
            try {
              await bookingsApi.verifyRazorpayPayment(data.booking.id, response);
              sessionStorage.removeItem(PENDING_BOOKING_KEY);
              navigate(`/booking/success?payment=razorpay&booking=${data.booking.id}`);
            } catch (err) {
              toast.error(parseError(err).message);
            }
          },
          onDismiss: async () => {
            sessionStorage.removeItem(PENDING_BOOKING_KEY);
            await bookingsApi.abandon(data.booking.id).catch(() => {});
            toast("Payment cancelled — your spot was not reserved.", { icon: "↺" });
          },
        });
        return;
      }
      if (data.requires_payment) {
        // Remember the booking so the success page can verify it (works even without webhooks)
        sessionStorage.setItem(PENDING_BOOKING_KEY, data.booking.id);
        window.location.assign(data.checkout_url);
        return;
      }
      toast.success("You're booked! Find it in your dashboard.");
      load();
    } catch (err) {
      toast.error(parseError(err).message);
    } finally {
      setBooking(false);
    }
  };

  if (status === "loading") return <PageSpinner label="Loading session…" />;
  if (status === "error") {
    return (
      <div className="container-page mt-16">
        <ErrorState title="Could not load session" message={error} onRetry={load} />
      </div>
    );
  }

  const isHost = session.can_manage;
  const booked = Boolean(session.my_booking);
  const seatsRatio = Math.min(session.seats_taken / Math.max(session.capacity, 1), 1);

  let cta;
  if (isHost) {
    cta = <Link to={`/creator/sessions/${session.id}/edit`} className="btn-ghost w-full"><Pencil className="h-4 w-4" /> Edit this session</Link>;
  } else if (session.is_past) {
    cta = <button className="btn-primary w-full" disabled>This session has ended</button>;
  } else if (session.status !== "published") {
    cta = <button className="btn-primary w-full" disabled>Not open for booking</button>;
  } else if (booked && session.my_booking.status === "confirmed") {
    cta = <Link to="/dashboard" className="btn-accent w-full"><CheckCircle2 className="h-4 w-4" /> You're booked · View booking</Link>;
  } else if (booked && session.my_booking.status === "pending") {
    cta = <button className="btn-primary w-full" onClick={onBook} disabled={booking}>{booking ? <Spinner /> : <CreditCard className="h-4 w-4" />} Complete payment</button>;
  } else if (session.is_sold_out) {
    cta = <button className="btn-primary w-full" disabled>Sold out</button>;
  } else {
    cta = (
      <button className="btn-primary w-full" onClick={onBook} disabled={booking}>
        {booking ? <Spinner /> : null}
        {user ? (Number(session.price) > 0 ? "Book now" : "Reserve your free spot") : "Sign in to book"}
      </button>
    );
  }

  const isPaid = Number(session.price) > 0;

  return (
    <div className="container-page pt-8">
      <Link to="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Back to sessions
      </Link>

      <div className="grid gap-10 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          <div className="card overflow-hidden">
            <Cover session={session} className="h-56 sm:h-80" />
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <span className="badge bg-saffron-50 text-saffron-600">{session.category_display}</span>
            {session.status === "cancelled" && <span className="badge bg-red-50 text-red-700">Cancelled</span>}
          </div>
          <h1 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">{session.title}</h1>
          <div className="mt-5 flex items-center gap-3">
            <Avatar src={session.creator.avatar_url} name={session.creator.display_name} size={44} />
            <div>
              <p className="text-sm font-semibold">Hosted by {session.creator.display_name}</p>
              {session.creator.bio && <p className="line-clamp-1 text-xs text-ink-muted">{session.creator.bio}</p>}
            </div>
          </div>
          <div className="prose prose-sm mt-8 max-w-none whitespace-pre-line leading-relaxed text-ink-soft">
            {session.description}
          </div>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-6">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-3xl font-semibold">{formatPrice(session.price)}</span>
              <span className="text-xs text-ink-muted">per person</span>
            </div>
            <dl className="mt-6 space-y-4 text-sm">
              <Detail icon={CalendarDays} label="When">{formatFullDateTime(session.starts_at)}</Detail>
              <Detail icon={Clock} label="Duration">{formatDuration(session.duration_minutes)}</Detail>
              <Detail icon={session.is_online ? Globe : MapPin} label={session.is_online ? "Online" : "Venue"}>
                {session.location || (session.is_online ? "Link shared after booking" : "—")}
              </Detail>
            </dl>
            <div className="mt-6">
              <div className="mb-1.5 flex items-center justify-between text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {session.seats_taken} booked</span>
                <span>{session.seats_remaining} seats left</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-sand-100">
                <div className="h-full rounded-full bg-sage-500" style={{ width: `${Math.max(seatsRatio * 100, 4)}%` }} />
              </div>
            </div>
            <div className="mt-6">{cta}</div>
            {!user && <p className="mt-3 text-center text-xs text-ink-muted">Sign in with Google or GitHub — it takes a few seconds.</p>}
            {isPaid && (config?.payment_provider) && user && !isHost && !booked && (
              <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-ink-muted">
                <CreditCard className="h-3.5 w-3.5" /> Secure checkout via {config.payment_provider === "razorpay" ? "Razorpay" : "Stripe"}
              </p>
            )}
          </div>
          {!isHost && (
            <p className="mt-4 px-2 text-xs leading-relaxed text-ink-muted">
              Free cancellation until the session starts. Your booking will appear in <Link to="/dashboard" className="link">My bookings</Link>.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}

function Detail({ icon: Icon, label, children }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sand-100 text-ink-soft">
        <Icon className="h-4 w-4" />
      </span>
      <div>
        <dt className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{label}</dt>
        <dd className="mt-0.5 text-ink">{children}</dd>
      </div>
    </div>
  );
}
