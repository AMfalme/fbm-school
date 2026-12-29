"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, CalendarDays, MapPin, Ticket, X } from "lucide-react";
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
  images?: Array<{ url?: string; alt?: string; caption?: string }>;
  registration?: { fee?: number; currency?: string };
}

export default function EventPromoModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [event, setEvent] = useState<PromoEvent | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [currency, setCurrency] = useState<string | null>("KES");

  const pathname = usePathname();

  const dismiss = () => {
    try {
      sessionStorage.setItem(MODAL_KEY, "1");
    } catch {
      // sessionStorage may be unavailable in some environments
    }
    setIsOpen(false);
  };

  const fetchPromoEvent = useCallback(async () => {
    try {
      const response = await fetch("/api/events/promo", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      if (!data || !data.event) return;
      setEvent(data.event);
      if (data.pricing?.ok) {
        setAmount(data.pricing.amount);
        setCurrency(data.pricing.currency);
      }
    } catch {
      // silently ignore promo fetch failures
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (pathname.startsWith("/admin")) return;
    if (sessionStorage.getItem(MODAL_KEY) === "1") return;
    const timer = setTimeout(() => {
      setIsOpen(true);
      void fetchPromoEvent();
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [pathname, fetchPromoEvent]);

  if (!isOpen) return null;

  const dateLabel = (() => {
    if (!event?.startDate) return "Date TBA";
    const start = event.startDate.toDate();
    const end = event.endDate ? event.endDate.toDate() : null;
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
  const priceLabel = amount !== null ? formatPrice(amount, currency) : "Price TBA";

  const cover = event?.images?.[0]?.url;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label="Upcoming event registration"
    >
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        onClick={dismiss}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl ring-1 ring-slate-200 overflow-hidden flex flex-col">
        <div className="flex items-end justify-between p-6">
          <button
            type="button"
            onClick={dismiss}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        <div className="relative h-48 overflow-hidden bg-gradient-to-br from-[#003d7a] to-[#0055b8]">
          {cover ? (
            <img
              src={cover}
              alt={event?.title ?? ""}
              className="absolute inset-0 h-full w-full object-cover"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = "none";
              }}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-white/30">
              <CalendarDays size={32} />
            </div>
          )}
        </div>

        <div className="p-6">
          <div className="flex items-center gap-2 mb-3">
            <Ticket size={16} className="text-[#0055b8]" />
            <span className="text-xs font-black uppercase tracking-wider text-slate-600">
              Upcoming Event
            </span>
          </div>
          <h2 className="text-2xl font-black text-slate-900 mb-2">
            {event?.title ?? "Event"}
          </h2>
          {event?.category && (
            <p className="mb-4 text-sm text-slate-600">{event.category}</p>
          )}
          <p className="text-sm text-slate-600 leading-relaxed mb-4">
            {event?.description ?? "Join us for this upcoming event."}
          </p>

          <div className="space-y-3 mb-6">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <CalendarDays size={16} className="shrink-0 text-[#0055b8]" />
              <span>{dateLabel}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <span className="shrink-0 text-[#0055b8]">{timeLabel}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <MapPin size={16} className="shrink-0 text-[#0055b8]" />
              <span>{venue}</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#003d7a] p-4 text-white mb-6">
            <p className="text-xs font-bold uppercase tracking-wider text-[#ffd966] mb-1">
              Registration fee
            </p>
            <p className="text-2xl font-black">{priceLabel}</p>
          </div>

          <div className="space-y-3">
            <Link
              href={`/events/${event?.id}/register`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0055b8] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
            >
              Register now
              <ArrowRight size={16} />
            </Link>
            <Link
              href={`/events/${event?.id}`}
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
