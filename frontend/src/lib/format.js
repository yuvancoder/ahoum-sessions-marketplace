import { format, formatDistanceToNowStrict, isToday, isTomorrow } from "date-fns";

const CURRENCY_SYMBOL = { inr: "₹", usd: "$", eur: "€", gbp: "£" };

export function formatPrice(value, currency = "inr") {
  const amount = Number(value || 0);
  if (amount === 0) return "Free";
  const symbol = CURRENCY_SYMBOL[(currency || "inr").toLowerCase()] || `${currency?.toUpperCase()} `;
  return `${symbol}${amount.toLocaleString(undefined, { maximumFractionDigits: amount % 1 ? 2 : 0 })}`;
}

export function formatDateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  const time = format(date, "h:mm a");
  if (isToday(date)) return `Today · ${time}`;
  if (isTomorrow(date)) return `Tomorrow · ${time}`;
  return format(date, "EEE, d MMM · h:mm a");
}

export function formatFullDateTime(value) {
  if (!value) return "";
  return format(new Date(value), "EEEE, d MMMM yyyy · h:mm a");
}

export function relativeTime(value) {
  if (!value) return "";
  return formatDistanceToNowStrict(new Date(value), { addSuffix: true });
}

export function formatDuration(minutes) {
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h}h` : null, m ? `${m}m` : null].filter(Boolean).join(" ");
}

export function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/** Convert a Date/ISO string into the value expected by <input type="datetime-local"> */
export function toLocalInputValue(value) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16);
}
