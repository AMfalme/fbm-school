"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { db } from "../lib/firebase";
import { collection, getDocs, type Timestamp } from "firebase/firestore";
import { ArrowRight, Calendar, Clock, MapPin, Sparkles } from "lucide-react";
import {
  eventFromData,
  isPubliclyVisible,
  type Event,
} from "../lib/events";

type EventFilter = "upcoming" | "all" | "past";

const FILTERS: { value: EventFilter; label: string }[] = [
  { value: "upcoming", label: "Upcoming" },
  { value: "all", label: "All events" },
  { value: "past", label: "Past" },
];

const formatLongDate = (timestamp: Timestamp | null): string => {
  if (!timestamp) return "Date TBA";
  return timestamp.toDate().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

const formatShortDate = (timestamp: Timestamp | null): string => {
  if (!timestamp) return "Date TBA";
  return timestamp.toDate().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const formatTime = (time?: string): string => {
  if (!time) return "Time TBA";
  const [hours, minutes] = time.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return "Time TBA";
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
};

const formatDateRange = (event: Event): string => {
  if (!event.startDate) return "Date TBA";
  if (!event.endDate) return formatLongDate(event.startDate);
  const start = event.startDate.toDate();
  const end = event.endDate.toDate();
  if (start.getTime() === end.getTime()) return formatLongDate(event.startDate);
  const startLabel = start.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const endLabel = end.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  return `${startLabel} – ${endLabel}`;
};

function EventImage({
  url,
  alt,
  className = "",
  priority = false,
}: {
  url?: string;
  alt: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#003d7a] via-[#0055b8] to-[#3b82f6] ${className}`}
    >
      <Calendar className="absolute left-1/2 top-1/2 h-12 w-12 -translate-x-1/2 -translate-y-1/2 text-white/30" />
      {url && (
        <img
          src={url}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          className="absolute inset-0 h-full w-full object-cover"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
    </div>
  );
}

function EventCard({ event }: { event: Event }) {
  const image = event.images[0];
  const hasMultipleDays = Boolean(
    event.startDate &&
      event.endDate &&
      event.startDate.toMillis() !== event.endDate.toMillis(),
  );

  return (
    <article className="group flex flex-col overflow-hidden rounded-3xl bg-white shadow-lg ring-1 ring-slate-100 transition duration-300 hover:-translate-y-1 hover:shadow-2xl">
      <div className="relative">
        <EventImage
          url={image?.url}
          alt={image?.alt || event.title}
          className="aspect-[4/3] w-full"
        />
        <div className="absolute left-4 top-4 flex flex-wrap gap-2">
          {event.category && (
            <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-slate-700 shadow-sm">
              {event.category}
            </span>
          )}
          {event.featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0055b8] px-3 py-1 text-xs font-bold text-white shadow-lg">
              <Sparkles size={12} /> Featured
            </span>
          )}
          {event.status === "cancelled" && (
            <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white shadow-lg">
              Cancelled
            </span>
          )}
        </div>
        {hasMultipleDays && (
          <span className="absolute bottom-4 left-4 rounded-full bg-slate-950/70 px-3 py-1 text-xs font-bold text-white">
            Multi-day
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-4 w-4 text-[#0055b8]" />
            {formatShortDate(event.startDate)}
          </span>
          {event.time && (
            <>
              <span aria-hidden>•</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-4 w-4 text-[#0055b8]" />
                {formatTime(event.time)}
              </span>
            </>
          )}
        </div>

        <h3 className="mt-3 text-xl font-black text-slate-900">
          <Link
            href={`/events/${event.id}`}
            className="transition-colors group-hover:text-[#0055b8]"
          >
            {event.title}
          </Link>
        </h3>

        <p className="mt-2 line-clamp-3 text-sm text-slate-600">{event.description}</p>

        <p className="mt-4 flex items-center gap-2 text-sm text-slate-500">
          <MapPin className="h-4 w-4 shrink-0 text-[#0055b8]" />
          <span className="truncate">{event.location || "Location TBA"}</span>
        </p>

        <div className="mt-auto pt-5">
          <Link
            href={`/events/${event.id}`}
            className="inline-flex items-center gap-2 text-sm font-bold text-[#0055b8] transition-all group-hover:gap-3"
          >
            Learn more
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default function EventsPage() {
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<EventFilter>("upcoming");

  useEffect(() => {
    let cancelled = false;

    const fetchEvents = async () => {
      try {
        const snapshot = await getDocs(collection(db, "events"));
        if (cancelled) return;
        setEvents(snapshot.docs.map((document) => eventFromData(document.data(), document.id)));
      } catch (error) {
        console.error("Error fetching events:", error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchEvents();

    return () => {
      cancelled = true;
    };
  }, []);

  const now = useMemo(() => new Date(), []);
  const publicEvents = useMemo(() => events.filter(isPubliclyVisible), [events]);

  const filteredEvents = useMemo(() => {
    return publicEvents
      .filter((event) => {
        if (filter === "all") return true;
        if (!event.startDate) return false;
        const date = event.startDate.toDate();
        return filter === "upcoming" ? date >= now : date < now;
      })
      .sort((a, b) => {
        const aTime = a.startDate?.toMillis() ?? Number.MAX_SAFE_INTEGER;
        const bTime = b.startDate?.toMillis() ?? Number.MAX_SAFE_INTEGER;
        return filter === "past" ? bTime - aTime : aTime - bTime;
      });
  }, [publicEvents, filter, now]);

  const counts = useMemo<Record<EventFilter, number>>(
    () => ({
      upcoming: publicEvents.filter((event) => {
        if (!event.startDate) return false;
        return event.startDate.toDate() >= now;
      }).length,
      all: publicEvents.length,
      past: publicEvents.filter((event) => {
        if (!event.startDate) return false;
        return event.startDate.toDate() < now;
      }).length,
    }),
    [publicEvents, now],
  );

  const featured: Event | undefined = filteredEvents[0];
  const rest = filteredEvents.slice(1);

  const emptyMessage =
    filter === "upcoming"
      ? "No upcoming events right now. Check back soon or explore every event."
      : filter === "past"
        ? "No past events to show yet."
        : "No events have been published yet.";

  return (
    <div className="min-h-screen bg-[#FFFDF9]">
      <Navbar />

      <main>
        <section className="relative overflow-hidden bg-gradient-to-br from-[#003d7a] via-[#0055b8] to-[#3b82f6]">
          <div
            className="absolute inset-0 opacity-[0.15]"
            style={{
              backgroundImage:
                "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
              backgroundSize: "22px 22px",
            }}
          />
          <div className="absolute -right-20 -top-20 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
          <div className="absolute -bottom-24 -left-20 h-80 w-80 rounded-full bg-blue-300/20 blur-3xl" />

          <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-blue-100">
                <Sparkles size={14} />
                Church events
              </span>
              <h1 className="mt-6 text-4xl font-black text-white sm:text-5xl lg:text-6xl">
                Gather, learn, and grow with us.
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-blue-100">
                Explore upcoming gatherings, conferences, and celebrations. Find an event
                you would love to be part of and save the date.
              </p>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
                Event calendar
              </h2>
              <p className="mt-2 text-slate-600">
                Browse what is coming up or look back at previous gatherings.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 shadow-lg ring-1 ring-slate-200">
              {FILTERS.map((option) => {
                const active = filter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setFilter(option.value)}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                      active
                        ? "bg-[#0055b8] text-white shadow"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {option.label}
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {counts[option.value]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {loading ? (
            <div className="py-20 text-center text-slate-500">Loading events...</div>
          ) : filteredEvents.length === 0 ? (
            <div className="mt-10 rounded-3xl bg-white px-6 py-16 text-center shadow-lg ring-1 ring-slate-100">
              <Calendar className="mx-auto h-14 w-14 text-slate-300" />
              <h3 className="mt-4 text-xl font-black text-slate-900">
                {filter === "all" && publicEvents.length === 0
                  ? "No events yet"
                  : "No events in this view"}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-slate-600">{emptyMessage}</p>
              {filter !== "all" && publicEvents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
                >
                  Show all events
                  <ArrowRight size={16} />
                </button>
              )}
            </div>
          ) : (
            <>
              {featured && (
                <section className="mt-10">
                  <div className="overflow-hidden rounded-[2rem] bg-white shadow-xl ring-1 ring-slate-100 transition hover:shadow-2xl">
                    <div className="grid lg:grid-cols-2">
                      <EventImage
                        url={featured.images[0]?.url}
                        alt={featured.images[0]?.alt || featured.title}
                        className="relative min-h-[320px] lg:min-h-[440px]"
                        priority
                      />

                      <div className="flex flex-col justify-center p-6 sm:p-10 lg:p-14">
                        <div className="flex flex-wrap items-center gap-2">
                          {featured.category && (
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                              {featured.category}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-2 rounded-full bg-[#0055b8]/10 px-3 py-1 text-xs font-bold text-[#0055b8]">
                            <Calendar className="h-4 w-4" />
                            {formatDateRange(featured)}
                          </span>
                          {featured.status === "cancelled" && (
                            <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
                              Cancelled
                            </span>
                          )}
                        </div>

                        <h3 className="mt-5 text-3xl font-black text-slate-900 sm:text-4xl">
                          <Link
                            href={`/events/${featured.id}`}
                            className="transition-colors hover:text-[#0055b8]"
                          >
                            {featured.title}
                          </Link>
                        </h3>

                        <p className="mt-4 line-clamp-3 text-slate-600">
                          {featured.description}
                        </p>

                        <div className="mt-6 space-y-3 text-sm text-slate-600">
                          <p className="flex items-center gap-3">
                            <Clock className="h-5 w-5 shrink-0 text-[#0055b8]" />
                            {formatTime(featured.time)}
                            {featured.timezone && (
                              <span className="text-slate-400">({featured.timezone})</span>
                            )}
                          </p>
                          <p className="flex items-center gap-3">
                            <MapPin className="h-5 w-5 shrink-0 text-[#0055b8]" />
                            {featured.location || "Location TBA"}
                          </p>
                        </div>

                        <Link
                          href={`/events/${featured.id}`}
                          className="mt-8 inline-flex w-fit items-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
                        >
                          View event details
                          <ArrowRight size={18} />
                        </Link>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {rest.length > 0 && (
                <section className="mt-14">
                  <div className="mb-6 flex items-end justify-between gap-4">
                    <h3 className="text-2xl font-black text-slate-900">More events</h3>
                    <span className="text-sm font-medium text-slate-500">
                      {rest.length} more
                    </span>
                  </div>

                  <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {rest.map((event) => (
                      <EventCard key={event.id} event={event} />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          <section className="mt-16 rounded-3xl bg-gradient-to-r from-[#003d7a] to-[#0055b8] p-8 text-white shadow-xl sm:p-12">
            <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div>
                <h2 className="text-2xl font-black sm:text-3xl">
                  Ready for your next event?
                </h2>
                <p className="mt-2 max-w-xl text-blue-100">
                  Have a question or want to get involved? Get in touch with the team
                  and we would love to hear from you.
                </p>
              </div>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#0055b8] transition-colors hover:bg-blue-50"
              >
                Contact us
                <ArrowRight size={18} />
              </Link>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}