"use client";

import Link from "next/link";
import { CalendarDays, Clock, MapPin, Ticket } from "lucide-react";
import { formatPrice, formatShortPrice } from "../lib/pricing";

interface EventPromoCardProps {
  id: string;
  title: string;
  category?: string;
  startDate?: { toDate: () => Date } | null;
  endDate?: { toDate: () => Date } | null;
  time?: string;
  location?: string;
  address?: string;
  description?: string;
  images?: Array<{ url?: string; alt?: string; caption?: string }>;
  registration?: { fee?: number; currency?: string };
  country?: string | null;
  countryName?: string | null;
  pricingAmount?: number | null;
  pricingCurrency?: string | null;
  pricingCategory?: string | null;
  size?: "compact" | "featured";
}

export default function EventPromoCard({
  id,
  title,
  category,
  startDate,
  endDate,
  time,
  location,
  description,
  images,
  registration,
  countryName,
  pricingAmount,
  pricingCurrency,
  pricingCategory,
  size = "compact",
}: EventPromoCardProps) {
  const cover = images?.[0]?.url;

  const dateLabel = (() => {
    if (!startDate) return "Date TBA";
    const start = startDate.toDate();
    const end = endDate ? endDate.toDate() : null;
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

  const regFee = registration?.fee;
  const regCurrency = registration?.currency;

  const price =
    pricingAmount !== null && pricingAmount !== undefined
      ? formatPrice(pricingAmount, pricingCurrency ?? "KES")
      : regFee !== undefined
        ? formatShortPrice(regFee, regCurrency ?? "KES")
        : null;

  const priceNote = countryName
    ? `${pricingCategory ? pricingCategory.charAt(0).toUpperCase() + pricingCategory.slice(1) : "Standard"} price for ${countryName}`
    : price
      ? "Registration fee"
      : null;

  const renderCompact = () => (
    <article className="group overflow-hidden rounded-3xl bg-white shadow-lg ring-1 ring-slate-100 transition duration-300 hover:-translate-y-1 hover:shadow-2xl">
      {cover ? (
        <div className="relative h-48 overflow-hidden rounded-3xl bg-gradient-to-br from-[#003d7a] to-[#0055b8]">
          <img
            src={cover}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        </div>
      ) : (
        <div className="h-48 rounded-3xl bg-gradient-to-br from-[#003d7a] to-[#0055b8] flex items-center justify-center text-white/30">
          <CalendarDays size={28} />
        </div>
      )}
      <div className="p-5">
        {category && (
          <p className="text-xs font-bold uppercase tracking-wider text-[#0055b8]">
            {category}
          </p>
        )}
        <h3 className="mt-2 text-xl font-black text-slate-900 sm:text-2xl">
          {title}
        </h3>
        <p className="mt-2 line-clamp-2 text-sm text-slate-600">
          {description || "Join us for this upcoming event."}
        </p>
        <div className="mt-4 space-y-2 text-sm text-slate-600">
          <div className="flex items-center gap-2">
            <CalendarDays size={16} className="text-[#0055b8]" />
            <span>{dateLabel}</span>
          </div>
          {time && (
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-[#0055b8]" />
              <span>{time}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <MapPin size={16} className="text-[#0055b8]" />
            <span>{location || "Venue TBA"}</span>
          </div>
        </div>
        {price && (
          <div className="mt-4 flex items-center gap-2">
            <Ticket size={16} className="text-[#0055b8] shrink-0" />
            <span className="font-bold text-slate-900">{price}</span>
            {priceNote && <span className="text-xs text-slate-500">{priceNote}</span>}
          </div>
        )}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link
            href={`/events/${id}/register`}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#0055b8] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
          >
            Register now
            <span className="text-lg">→</span>
          </Link>
          <Link
            href={`/events/${id}`}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Event details
            <span className="text-lg">→</span>
          </Link>
        </div>
      </div>
    </article>
  );

  const renderFeatured = () => (
    <article className="group overflow-hidden rounded-3xl bg-white shadow-lg ring-1 ring-slate-100 transition duration-300 hover:-translate-y-1 hover:shadow-2xl lg:grid lg:grid-cols-12 lg:gap-8">
      <div className="lg:col-span-7 relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#003d7a] to-[#0055b8]">
        {cover ? (
          <img
            src={cover}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover opacity-70"
          />
        ) : null}
        <div className="absolute inset-0 bg-[#003d7a]/40" />
        <div className="relative z-10 p-6 lg:p-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-3 py-1 text-xs font-bold text-white">
            <span className="h-2 w-2 rounded-full bg-[#ffd966]" />
            Featured Event
          </div>
          {category && <p className="mt-3 text-sm text-blue-100">{category}</p>}
          <h2 className="mt-2 text-2xl font-black text-white sm:text-3xl">
            {title}
          </h2>
          <p className="mt-4 max-w-xl text-blue-100 leading-relaxed">
            {description || "Join us for this upcoming event."}
          </p>
          <div className="mt-6 space-y-3 text-sm text-blue-100">
            <div className="flex items-center gap-2">
              <CalendarDays size={16} className="text-[#ffd966]" />
              <span>{dateLabel}</span>
            </div>
            {time && (
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-[#ffd966]" />
                <span>{time}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <MapPin size={16} className="text-[#ffd966]" />
              <span>{location || "Venue TBA"}</span>
            </div>
          </div>
          {price && (
            <div className="mt-6 rounded-xl bg-white/10 p-4 text-white">
              <p className="text-xs font-bold uppercase tracking-wider text-[#ffd966] mb-1">
                Registration fee
              </p>
              <p className="text-2xl font-black">{price}</p>
              {priceNote && <p className="mt-1 text-xs text-blue-200">{priceNote}</p>}
            </div>
          )}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href={`/events/${id}/register`}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-black text-[#0055b8] transition-colors hover:bg-blue-50"
            >
              Register now
              <span className="text-lg">→</span>
            </Link>
            <Link
              href={`/events/${id}`}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-white/20"
            >
              Event details
              <span className="text-lg">→</span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  );

  return size === "featured" ? renderFeatured() : renderCompact();
}
