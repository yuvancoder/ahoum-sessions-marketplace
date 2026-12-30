import { CheckCircle2, Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { bookingsApi } from "../api";
import { PageSpinner } from "../components/Skeletons";

const PENDING_BOOKING_KEY = "ahoum.pendingBookingId";

/**
 * Payment result page.
 * - Razorpay: the SPA verified the signature first, then lands here with ?payment=razorpay&booking=<id>.
 * - Stripe: returns with ?checkout_session_id=… and we verify the payment (fallback for webhooks).
 */
export default function BookingSuccess() {
  const [params] = useSearchParams();
  const [booking, setBooking] = useState(null);
  const [state, setState] = useState("verifying");

  useEffect(() => {
    const bookingId = params.get("payment") === "razorpay" ? params.get("booking") : sessionStorage.getItem(PENDING_BOOKING_KEY);
    if (params.get("payment") === "razorpay" && bookingId) {
      bookingsApi
        .get(bookingId)
        .then(({ data }) => {
          setBooking(data);
          setState(data.status === "confirmed" ? "confirmed" : "pending");
        })
        .catch(() => setState("unknown"));
      return;
    }
    if (!params.get("checkout_session_id") || !bookingId) {
      setState("unknown");
      return;
    }
    let attempts = 0;
    const tryConfirm = async () => {
      attempts += 1;
      try {
        const { data } = await bookingsApi.confirmPayment(bookingId);
        if (data.status === "confirmed") {
          sessionStorage.removeItem(PENDING_BOOKING_KEY);
          setBooking(data);
          setState("confirmed");
          return;
        }
      } catch {
        /* retry below */
      }
      if (attempts < 5) setTimeout(tryConfirm, 1500 * attempts);
      else setState("pending");
    };
    tryConfirm();
  }, [params]);

  if (state === "verifying") return <PageSpinner label="Confirming your payment…" />;

  return (
    <div className="container-page grid min-h-[60vh] place-items-center py-16">
      <div className="card w-full max-w-md animate-fadeUp p-10 text-center">
        {state === "confirmed" && booking ? (
          <>
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sage-100 text-sage-700"><CheckCircle2 className="h-8 w-8" /></span>
            <h1 className="mt-6 text-2xl font-semibold">Payment successful</h1>
            <p className="mt-2 text-sm text-ink-muted">
              Your spot for <strong className="text-ink">{booking.session.title}</strong> is confirmed. See you there!
            </p>
          </>
        ) : (
          <>
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-saffron-50 text-saffron-600"><Clock className="h-8 w-8" /></span>
            <h1 className="mt-6 text-2xl font-semibold">{state === "pending" ? "Payment processing" : "Thanks for your payment"}</h1>
            <p className="mt-2 text-sm text-ink-muted">
              {state === "pending"
                ? "Your payment is still being processed. It will appear in your bookings shortly."
                : "We could not find the booking in this browser. Check My bookings for the latest status."}
            </p>
          </>
        )}
        <div className="mt-8 flex flex-col gap-3">
          <Link to="/dashboard" className="btn-primary">Go to my bookings</Link>
          <Link to="/" className="btn-ghost">Explore more sessions</Link>
        </div>
      </div>
    </div>
  );
}
