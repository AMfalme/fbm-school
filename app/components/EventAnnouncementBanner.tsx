"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, X } from "lucide-react";

const BANNER_KEY = "fbm:event-banner-dismissed";

interface PromoEvent {
  id: string;
  title: string;
  startDate?: { toDate: () => Date } | null;
  endDate?: { toDate: () => Date } | null;
  location?: string;
}

export default function EventAnnouncementBanner() {
  const [isOpen, setIsOpen] = useState(false);
  const [event, setEvent] = useState<PromoEvent | null>(null);
  const [loading, setLoading] = useState(true);

  const dismiss = () => {
    try {
      sessionStorage.setItem(BANNER_KEY, "1");
    } catch {
      // sessionStorage unavailable
    }
    setIsOpen(false);
  };

  const fetchPromoEvent = async () => {
    try {
      const response = await fetch("/api/events/promo", { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to load promo event.");
      const data = await response.json();
      if (!data || !data.event) {
        setLoading(false);
        return;
      }
      setEvent(data.event);
      setIsOpen(true);
    } catch (err) {
      console.error("Error loading announcement banner:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(BANNER_KEY) === "1") {
      setLoading(false);
      return;
    }
    void fetchPromoEvent();
  }, []);

  if (!isOpen || !event) return null;

  const dateLabel = (() => {
    if (!event.startDate) return "";
    const start = event.startDate.toDate();
    const end = event.endDate ? event.endDate.toDate() : null;
    if (!end || start.getTime() === end.getTime()) {
      return start.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
    }
    return `${start.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    })} – ${end.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    })}`;
  })();

  return (
    <div
      className="fixed top-0 left-0 right-0 z-[50] bg-[#003d7a] text-white"
      role="banner"
      aria-label="Upcoming event announcement"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <CalendarDays size={16} className="text-[#ffd966] shrink-0" />
            <span>
              {event.title} &middot; {dateLabel || "Upcoming"} &middot;
              {event.location || "Venue TBA"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/events/${event.id}/register`}
              className="inline-flex items-center gap-2 rounded-md bg-[#ffd966] px-4 py-2 text-xs font-black text-[#003d7a] hover:bg-[#ffc933] transition-colors"
            >
              Register now
              <ArrowRight size={14} />
            </Link>
            <button
              type="button"
              onClick={dismiss}
              className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-md transition-colors"
              aria-label="Dismiss announcement"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
