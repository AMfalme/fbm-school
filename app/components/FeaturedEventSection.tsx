"use client";

import { useEffect, useState } from "react";
import { eventFromData, type Event } from "../lib/events";

export default function FeaturedEventSection() {
  const [event, setEvent] = useState<Event | null>(null);
  const [loading, setLoading] = useState(true);
  const [price, setPrice] = useState<{ amount: number; currency: string; countryName: string | null; category: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/events/promo", { cache: "no-store" });
        if (!response.ok) throw new Error("Failed to load featured event.");
        const data = await response.json();
        if (cancelled || !data?.event) {
          setLoading(false);
          return;
        }
        const evt = eventFromData(data.event, data.event.id);
        setEvent(evt);
        if (data.pricing?.ok) {
          setPrice({
            amount: data.pricing.amount,
            currency: data.pricing.currency,
            countryName: data.countryName,
            category: data.pricing.category,
          });
        }
      } catch (err) {
        console.error("Error loading featured event:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <section
        aria-labelledby="featured-event-heading"
        className="relative overflow-hidden rounded-[36px] border border-[#FFD966]/50 bg-gradient-to-br from-[#fff9e9] via-white to-[#eef5ff] p-6 sm:p-10 lg:p-12"
      >
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="h-8 w-48 animate-pulse rounded-full bg-slate-200" />
            <h2 className="h-12 w-64 animate-pulse rounded-lg bg-slate-200" />
            <p className="h-6 w-full animate-pulse rounded bg-slate-200" />
            <p className="h-5 w-3/4 animate-pulse rounded bg-slate-200" />
          </div>
          <div className="h-80 animate-pulse rounded-[28px] bg-slate-200 lg:col-span-5" />
        </div>
      </section>
    );
  }

  if (!event) return null;

  return (
    <section
      aria-labelledby="featured-event-heading"
      className="relative overflow-hidden rounded-[36px] border border-[#FFD966]/50 bg-gradient-to-br from-[#fff9e9] via-white to-[#eef5ff] p-6 sm:p-10 lg:p-12"
    >
      <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#FFD966]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-blue-100/70 blur-3xl" />

      <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#e8d18c] bg-white/80 px-4 py-2 text-xs font-bold uppercase tracking-[0.16em] text-[#8a6500]">
            <span className="h-2 w-2 rounded-full bg-[#d6a400]" />
            Featured Event
          </div>

          <div className="space-y-3">
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-[#0055b8]">
              Freedom Baptist Mission
            </p>
            <h2
              id="featured-event-heading"
              className="text-3xl font-black leading-tight tracking-tight text-slate-950 sm:text-4xl"
            >
              {event.title}
            </h2>
            <p className="max-w-2xl text-base font-semibold leading-relaxed text-[#0055b8] sm:text-lg">
              {event.category ? `Category: ${event.category}` : "Join us for this special gathering."}
            </p>
          </div>

          <p className="max-w-2xl text-sm leading-7 text-slate-600 sm:text-base">
            {event.description || "Join us for this upcoming event."}
          </p>

          <div className="flex flex-wrap gap-3 text-sm">
            <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/85 px-4 py-2.5 font-semibold text-slate-700">
              <span aria-hidden="true">📅</span>
              {event.startDate ? event.startDate.toDate().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "Date TBA"}
            </span>
            {event.location && (
              <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/85 px-4 py-2.5 font-semibold text-slate-700">
                <span aria-hidden="true">📍</span>
                {event.location}
              </span>
            )}
            {price && (
              <span className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/85 px-4 py-2.5 font-semibold text-slate-700">
                <span aria-hidden="true">💰</span>
                {price.amount === 0 ? "Free" : `${price.currency} ${price.amount.toLocaleString()}`}
                {price.countryName && (
                  <span className="text-xs text-slate-500 ml-2">({price.countryName})</span>
                )}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row">
            <a
              href={`/events/${event.id}/register`}
              className="inline-flex h-12 items-center justify-center rounded-xl bg-[#0055b8] px-6 text-sm font-bold text-white shadow-lg shadow-blue-900/10 transition hover:-translate-y-0.5 hover:bg-[#003d7a]"
            >
              Register now
              <span aria-hidden="true" className="ml-2 text-lg">→</span>
            </a>
            <a
              href={`/events/${event.id}`}
              className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-200 bg-white/90 px-6 text-sm font-bold text-slate-700 transition hover:bg-white"
            >
              Event details
            </a>
          </div>
        </div>

        <div className="lg:col-span-5">
          {event.images?.[0]?.url ? (
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#003d7a] via-[#0055b8] to-[#087a55] p-7 text-white shadow-[0_24px_60px_-24px_rgba(0,61,122,0.55)] sm:p-9">
              <img
                src={event.images[0].url}
                alt={event.images[0].alt || event.title}
                className="absolute inset-0 h-full w-full object-cover opacity-60"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = "none";
                }}
              />
              <div className="relative z-10 space-y-7">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#FFD966]">
                    The Event Theme
                  </span>
                  <span aria-hidden="true" className="text-3xl">📖</span>
                </div>
                {event.theme ? (
                  <>
                    <blockquote className="text-2xl font-black leading-snug tracking-tight sm:text-3xl">
                      “{event.theme.title}”
                    </blockquote>
                    <div className="h-px bg-white/20" />
                    <div className="space-y-3">
                      <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-100">
                        A time for
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          ...(event.activities?.slice(0, 3) ?? ["Bible Teaching", "Worship", "Fellowship"]),
                        ].map((item) => (
                          <span
                            key={item}
                            className="rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                    {event.theme.scripture && (
                      <p className="text-sm font-medium text-blue-100">
                        {event.theme.scripture}
                        {event.theme.reference && ` — ${event.theme.reference}`}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <blockquote className="text-2xl font-black leading-snug tracking-tight sm:text-3xl">
                      “Join us for this special gathering.”
                    </blockquote>
                    <div className="h-px bg-white/20" />
                    <div className="space-y-3">
                      <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-100">
                        A time for
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          ...(event.activities?.slice(0, 3) ?? ["Bible Teaching", "Worship", "Fellowship"]),
                        ].map((item) => (
                          <span
                            key={item}
                            className="rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#003d7a] via-[#0055b8] to-[#087a55] p-7 text-white shadow-[0_24px_60px_-24px_rgba(0,61,122,0.55)] sm:p-9">
              <div className="absolute inset-0 flex items-center justify-center text-white/30">
                <span className="text-4xl">📅</span>
              </div>
              <div className="relative z-10 space-y-7">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#FFD966]">
                    The Event Theme
                  </span>
                  <span aria-hidden="true" className="text-3xl">📖</span>
                </div>
                <blockquote className="text-2xl font-black leading-snug tracking-tight sm:text-3xl">
                  “Join us for this special gathering.”
                </blockquote>
                <div className="h-px bg-white/20" />
                <div className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-100">
                    A time for
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      ...(event.activities?.slice(0, 3) ?? ["Bible Teaching", "Worship", "Fellowship"]),
                    ].map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}