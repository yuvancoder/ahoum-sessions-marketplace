import toast from "react-hot-toast";

/**
 * Open Razorpay Checkout for an order created by the backend.
 *
 * The backend only sends the public key id and order id. The payment signature returned by
 * Razorpay is verified on the server before the booking is confirmed.
 */
export function openRazorpayCheckout(payment, session, user, { onSuccess, onDismiss } = {}) {
  if (!window.Razorpay) {
    toast.error("Payment window could not load. Check your connection and try again.");
    return null;
  }

  const rzp = new window.Razorpay({
    key: payment.key_id,
    order_id: payment.order_id,
    amount: payment.amount,
    currency: payment.currency,
    name: "Ahoum",
    description: session?.title,
    image: "/favicon.svg",
    prefill: { name: user?.name || "", email: user?.email || "" },
    notes: { session_id: session?.id },
    theme: { color: "#2b2344", backdrop_color: "#141020" },
    handler: (response) => onSuccess?.(response),
    modal: {
      ondismiss: () => onDismiss?.(),
      escape: true,
      confirm_close: true,
    },
  });

  rzp.on("payment.failed", (response) => {
    toast.error(response?.error?.description || "Payment failed. Please try again.");
  });

  rzp.open();
  return rzp;
}
