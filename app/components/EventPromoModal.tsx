
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  Ticket,
  X,
} from "lucide-react";
import { formatPrice } from "../lib/pricing";

const MODAL_KEY = "fbm:event-promo-modal-dismissed";
const DELAY_MS = 45000;

interface PromoEvent {
  id: string;
  title: string;
  category?: string;
  startDate?: { toDate: () => Date } | null;
  endDate?: { toDate: () => Date } | null;
  time?: string;
  timezone?: string;
  location?: string;
  address?: string;
  description?: string;
  images?: Array<{
    url?: string;
    alt?: string;
    caption?: string;
  }>;
  registration?: {
    fee?: number;
    currency?: string;
  };
}

export default function EventPromoModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [event, setEvent] = useState<PromoEvent | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState<string | null>("KES");

  const pathname = usePathname();

  const dismiss = useCallback(() => {
    try {
      sessionStorage.setItem(MODAL_KEY, "1");
    } catch {
      // sessionStorage may be unavailable.
    }

    setIsOpen(false);
  }, []);

  const fetchPromoEvent = useCallback(async () => {
    try {
      const response = await fetch("/api/events/promo", {
        cache: "no-store",
      });

      if (!response.ok) return;

      const data = await response.json();

      if (!data?.event) return;

      setEvent(data.event);

      if (data.pricing?.ok) {
        setAmount(data.pricing.amount);
        setCurrency(data.pricing.currency);
      }
    } catch {
      // Silently ignore promo fetch failures.
    }
  }, []);

  // Display the modal after 45 seconds.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (pathname.startsWith("/admin")) return;

    try {
      if (sessionStorage.getItem(MODAL_KEY) === "1") return;
    } catch {
      // Continue if sessionStorage is unavailable.
    }

    const timer = setTimeout(() => {
      setIsOpen(true);
      void fetchPromoEvent();
    }, DELAY_MS);

    return () => clearTimeout(timer);
  }, [pathname, fetchPromoEvent]);

  // Prevent background scrolling while the modal is open.
  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dismiss();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, dismiss]);

  if (!isOpen) return null;

  const dateLabel = (() => {
    if (!event?.startDate) return "Date TBA";

    const start = event.startDate.toDate();
    const end = event.endDate
      ? event.endDate.toDate()
      : null;

    if (!end || start.getTime() === end.getTime()) {
      return start.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    }

    return `${start.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })} – ${end.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })}`;
  })();

  const timeLabel = event?.time ?? "Time TBA";
  const venue = event?.location ?? "Venue TBA";

  const priceLabel =
    amount !== null
      ? formatPrice(amount, currency)
      : "Price TBA";

  const cover = event?.images?.[0]?.url;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Upcoming event registration"
      onClick={dismiss}
    >
      {/* Modal content */}
      <div
        className="relative flex w-full max-w-md max-h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-2xl sm:rounded-3xl bg-white shadow-2xl ring-1 ring-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Event cover */}
        <div className="relative h-40 sm:h-48 shrink-0 overflow-hidden bg-gradient-to-br from-[#003d7a] to-[#0055b8]">
          {cover ? (
            <img
              src={cover}
              alt={
                event?.images?.[0]?.alt ??
                event?.title ??
                "Upcoming event"
              }
              className="absolute inset-0 h-full w-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display =
                  "none";
              }}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-white/30">
              <CalendarDays size={40} />
            </div>
          )}

          {/* Close button */}
          <button
            type="button"
            onClick={dismiss}
            className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow-lg transition-all hover:bg-white hover:text-[#003d7a] hover:scale-105"
            aria-label="Close event announcement"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable event information */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {/* Event label */}
          <div className="mb-3 flex items-center gap-2">
            <Ticket
              size={16}
              className="shrink-0 text-[#0055b8]"
            />

            <span className="text-xs font-black uppercase tracking-wider text-slate-600">
              Upcoming Event
            </span>
          </div>

          {/* Event title */}
          <h2 className="mb-2 text-2xl font-black leading-tight text-slate-900">
            {event?.title ?? "Event"}
          </h2>

          {event?.category && (
            <p className="mb-3 text-sm font-medium text-slate-600">
              {event.category}
            </p>
          )}

          {/* Description */}
          <p className="mb-5 text-sm leading-relaxed text-slate-600">
            {event?.description ??
              "Join us for this upcoming event."}
          </p>

          {/* Event details */}
          <div className="mb-6 space-y-3">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <CalendarDays
                size={17}
                className="shrink-0 text-[#0055b8]"
              />

              <span>{dateLabel}</span>
            </div>

            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span className="shrink-0 font-medium text-[#0055b8]">
                {timeLabel}
              </span>
              {event?.timezone && (
                <span className="text-xs text-slate-500">
                  ({event.timezone})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-sm text-slate-600">
              <MapPin
                size={17}
                className="shrink-0 text-[#0055b8]"
              />

              <span>
                {venue}
                {event?.address && `, ${event.address}`}
              </span>
            </div>
          </div>

          {/* Registration fee */}
          <div className="mb-6 rounded-xl bg-[#003d7a] p-4 text-white">
            <p className="mb-1 text-xs font-bold uppercase tracking-wider text-[#ffd966]">
              Registration fee
            </p>

            <p className="text-2xl font-black">
              {priceLabel}
            </p>
          </div>

          {/* Action buttons */}
          <div className="space-y-3">
            <Link
              href={`/events/${event?.id}/register`}
              onClick={dismiss}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0055b8] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
            >
              Register now
              <ArrowRight size={16} />
            </Link>

            <Link
              href={`/events/${event?.id}`}
              onClick={dismiss}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Explore event
              <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
