import { CalendarDays, Clock, MapPin, Users, Video } from "lucide-react";
import { Link } from "react-router-dom";
import { categoryVisual } from "../lib/categories";
import { formatDateTime, formatDuration, formatPrice } from "../lib/format";
import Avatar from "./Avatar";

export function Cover({ session, className = "h-44", showBadge = true }) {
  const visual = categoryVisual(session.category);
  const Icon = visual.icon;
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${visual.gradient} ${className}`}>
      {session.cover_url ? (
        <img
          src={session.cover_url}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
          onError={(e) => (e.currentTarget.style.display = "none")}
        />
      ) : (
        <div className="grid h-full w-full place-items-center opacity-70">
          <Icon className="h-12 w-12 text-white/80" />
        </div>
      )}
      <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
        {showBadge && <span className="badge border border-white/10 bg-black/60 text-ink backdrop-blur">{session.category_display}</span>}
        {session.is_sold_out && !session.is_past && <span className="badge bg-red-600 text-white">Sold out</span>}
        {session.is_past && <span className="badge bg-ink/80 text-white">Ended</span>}
      </div>
    </div>
  );
}

export default function SessionCard({ session }) {
  const seatsRatio = Math.min(session.seats_taken / Math.max(session.capacity, 1), 1);
  const fewLeft = session.seats_remaining > 0 && session.seats_remaining <= Math.max(2, Math.ceil(session.capacity * 0.2));

  return (
    <Link to={`/sessions/${session.id}`} className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lift">
      <Cover session={session} />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-3 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="h-3.5 w-3.5" /> {formatDateTime(session.starts_at)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> {formatDuration(session.duration_minutes)}
          </span>
        </div>
        <h3 className="mt-2 line-clamp-2 text-lg font-semibold leading-snug text-ink">{session.title}</h3>
        <div className="mt-3 flex items-center gap-2">
          <Avatar src={session.creator?.avatar_url} name={session.creator?.display_name} size={22} />
          <span className="truncate text-xs text-ink-muted">by {session.creator?.display_name}</span>
          <span className="ml-auto inline-flex items-center gap-1 text-xs text-ink-muted">
            {session.is_online ? <Video className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
            {session.is_online ? "Online" : "In person"}
          </span>
        </div>

        <div className="mt-auto pt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className={`inline-flex items-center gap-1 ${fewLeft ? "font-semibold text-saffron-600" : "text-ink-muted"}`}>
              <Users className="h-3.5 w-3.5" />
              {session.seats_remaining > 0 ? `${session.seats_remaining} of ${session.capacity} seats left` : "Fully booked"}
            </span>
            <span className="font-display text-lg font-semibold text-ink">{formatPrice(session.price)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-sand-100">
            <div
              className={`h-full rounded-full ${fewLeft ? "bg-saffron-500" : "bg-sage-500"}`}
              style={{ width: `${Math.max(seatsRatio * 100, 4)}%` }}
            />
          </div>
        </div>
      </div>
    </Link>
  );
}
