import { XCircle } from "lucide-react";
import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { bookingsApi } from "../api";

const PENDING_BOOKING_KEY = "ahoum.pendingBookingId";

export default function BookingCancel() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");

  useEffect(() => {
    const bookingId = sessionStorage.getItem(PENDING_BOOKING_KEY);
    if (bookingId) {
      bookingsApi.abandon(bookingId).catch(() => {});
      sessionStorage.removeItem(PENDING_BOOKING_KEY);
    }
  }, []);

  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-16">
      <div className="card w-full max-w-md p-10 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-red-50 text-red-600"><XCircle className="h-8 w-8" /></span>
        <h1 className="mt-6 text-2xl font-semibold">Payment cancelled</h1>
        <p className="mt-2 text-sm text-ink-muted">No money was taken and your spot was not booked. You can try again any time.</p>
        <div className="mt-8 flex flex-col gap-3">
          {sessionId && <Link to={`/sessions/${sessionId}`} className="btn-primary">Back to session</Link>}
          <Link to="/" className="btn-ghost">Explore other sessions</Link>
        </div>
      </div>
    </div>
  );
}
