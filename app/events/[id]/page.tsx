"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Backpack,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Play,
  Sparkles,
  Ticket,
  Trophy,
  Users,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import type { Timestamp } from "firebase/firestore";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { db } from "../../lib/firebase";
import {
  eventFromData,
  isPromotableEvent,
  type Event,
  type EventImage,
  type EventVideo,
} from "../../lib/events";
import {
  formatPrice,
  formatShortPrice,
  categoryLabel,
  getEventPricingSummary,
} from "../../lib/pricing";

type LoadState = "loading" | "ready" | "missing" | "private" | "error";

const formatDate = (
  timestamp: Timestamp | null,
  timeZone: string | undefined,
  options: Intl.DateTimeFormatOptions,
): string => {
  if (!timestamp) return "Date TBA";
  return timestamp.toDate().toLocaleDateString("en-US", { ...options, timeZone });
};

const formatLongDate = (timestamp: Timestamp | null, timeZone?: string): string =>
  formatDate(timestamp, timeZone, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

const formatDateRange = (event: Event): string => {
  if (!event.startDate) return "Date TBA";
  if (!event.endDate || event.startDate.toMillis() === event.endDate.toMillis()) {
    return formatLongDate(event.startDate, event.timezone);
  }

  const start = event.startDate.toDate();
  const end = event.endDate.toDate();
  const startYear = Number(
    start.toLocaleDateString("en-US", { year: "numeric", timeZone: event.timezone }),
  );
  const endYear = Number(
    end.toLocaleDateString("en-US", { year: "numeric", timeZone: event.timezone }),
  );
  const sameYear = startYear === endYear;

  const startLabel = start.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    ...(sameYear ? { year: "numeric" } : {}),
    timeZone: event.timezone,
  });
  const endLabel = end.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: event.timezone,
  });

  return `${startLabel} – ${endLabel}`;
};

const formatTime = (time?: string): string => {
  if (!time) return "Time TBA";
  const [hours, minutes] = time.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return "Time TBA";
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
};

const splitDescription = (description: string): string[] =>
  description
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

const getYouTubeId = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.replace(/^(www|m|music)\./, "");

    if (hostname === "youtu.be") {
      return parsed.pathname.slice(1).split("/")[0] || null;
    }

    if (hostname === "youtube.com" || hostname === "youtube-nocookie.com") {
      const videoId = parsed.searchParams.get("v");
      if (videoId) return videoId;

      const match = parsed.pathname.match(/\/(?:embed|shorts|live)\/([^/?#]+)/);
      return match?.[1] ?? null;
    }
  } catch {
    return null;
  }

  return null;
};

const getVimeoId = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/^(?:\/video\/)?(\d+)/);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
};

const isDirectVideoUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();
    return (
      (host.includes("cloudinary.com") && /\/video\//.test(pathname)) ||
      /\.(mp4|webm|ogg|mov)(\?|#|$)/i.test(pathname)
    );
  } catch {
    return false;
  }
};

const getEmbedUrl = (video: EventVideo): string | null => {
  if (!video.url) return null;

  const provider =
    video.provider === "youtube" || video.provider === "vimeo"
      ? video.provider
      : /youtube\.com|youtu\.be/i.test(video.url)
        ? "youtube"
        : /vimeo\.com/i.test(video.url)
          ? "vimeo"
          : "other";

  if (provider === "youtube") {
    const videoId = getYouTubeId(video.url);
    return videoId ? `https://www.youtube-nocookie.com/embed/${videoId}` : null;
  }

  if (provider === "vimeo") {
    const videoId = getVimeoId(video.url);
    return videoId ? `https://player.vimeo.com/video/${videoId}` : null;
  }

  return null;
};

function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0055b8]/10 text-[#0055b8]">
        <Icon size={18} />
      </span>
      <div>
        <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</dt>
        <dd className="mt-1 text-sm font-medium leading-6 text-slate-800">{children}</dd>
      </div>
    </div>
  );
}

function ListCard({
  icon: Icon,
  title,
  items,
  numbered = false,
}: {
  icon: LucideIcon;
  title: string;
  items: string[];
  numbered?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <div className="rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-100">
      <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
        <Icon size={18} className="text-[#0055b8]" />
        {title}
      </h3>
      <ul className="mt-4 space-y-2.5">
        {items.map((item, index) => (
          <li key={`${title}-${index}`} className="flex gap-2.5 text-sm text-slate-600">
            {numbered ? (
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-black text-[#0055b8] ring-1 ring-slate-200">
                {index + 1}
              </span>
            ) : (
              <Check size={16} className="mt-0.5 shrink-0 text-[#0055b8]" />
            )}
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Gallery({ images }: { images: EventImage[] }) {
  const ordered = useMemo(
    () => [...images].sort((a, b) => a.order - b.order),
    [images],
  );
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    if (lightboxIndex === null) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightboxIndex(null);
        return;
      }
      if (event.key === "ArrowRight") {
        setLightboxIndex((current) =>
          current === null ? null : (current + 1) % ordered.length,
        );
      }
      if (event.key === "ArrowLeft") {
        setLightboxIndex((current) =>
          current === null ? null : (current - 1 + ordered.length) % ordered.length,
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [lightboxIndex, ordered]);

  if (ordered.length === 0) return null;

  return (
    <section className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-slate-100 sm:p-10">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">Gallery</h2>
          <p className="mt-2 text-sm text-slate-600">Photos from the event.</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
          {ordered.length} photos
        </span>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        {ordered.map((image, index) => (
          <button
            key={image.id}
            type="button"
            onClick={() => setLightboxIndex(index)}
            className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#003d7a] via-[#0055b8] to-[#3b82f6] ${
              index === 0 ? "col-span-2 aspect-[16/9]" : "aspect-square"
            }`}
            aria-label={`Open photo ${index + 1} of ${ordered.length}`}
          >
            {image.url ? (
              <img
                src={image.url}
                alt={image.alt || image.caption || `Event photo ${index + 1}`}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            ) : (
              <CalendarDays className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-white/30" />
            )}
            {image.caption && (
              <span className="absolute inset-x-3 bottom-3 rounded-lg bg-slate-950/60 px-3 py-1.5 text-xs font-medium text-white">
                {image.caption}
              </span>
            )}
          </button>
        ))}
      </div>

      {lightboxIndex !== null && ordered[lightboxIndex] && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/90 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Event photo ${lightboxIndex + 1} of ${ordered.length}`}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="absolute inset-0 cursor-default"
            aria-label="Close photo"
          />
          <div className="relative max-h-[90vh] w-full max-w-5xl">
            {ordered[lightboxIndex].url ? (
              <img
                src={ordered[lightboxIndex].url}
                alt={
                  ordered[lightboxIndex].alt ||
                  ordered[lightboxIndex].caption ||
                  `Event photo ${lightboxIndex + 1}`
                }
                className="max-h-[85vh] w-full rounded-2xl object-contain"
              />
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-2xl bg-white/10 text-white">
                <CalendarDays size={40} />
              </div>
            )}
            <div className="mt-3 flex flex-col gap-3 text-white sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm font-medium">
                {ordered[lightboxIndex].caption ||
                  `Photo ${lightboxIndex + 1} of ${ordered.length}`}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((current) =>
                      current === null
                        ? null
                        : (current - 1 + ordered.length) % ordered.length,
                    )
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
                  aria-label="Previous photo"
                >
                  <ChevronLeft size={20} />
                </button>
                <span className="text-sm font-bold">
                  {lightboxIndex + 1} / {ordered.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIndex((current) =>
                      current === null
                        ? null
                        : (current + 1) % ordered.length,
                    )
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
                  aria-label="Next photo"
                >
                  <ChevronRight size={20} />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
                  aria-label="Close photo"
                >
                  <X size={20} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Videos({ videos }: { videos: EventVideo[] }) {
  if (videos.length === 0) return null;

  return (
    <section className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-slate-100 sm:p-10">
      <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">Videos</h2>
      <p className="mt-2 text-sm text-slate-600">
        Highlights and recaps from the event.
      </p>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        {videos.map((video, index) => {
          const embed = getEmbedUrl(video);
          const direct = video.source === "upload" || isDirectVideoUrl(video.url);

          return (
            <div
              key={video.id}
              className="overflow-hidden rounded-2xl bg-slate-50 ring-1 ring-slate-200"
            >
              {direct ? (
                <div className="aspect-video">
                  <video
                    src={video.url}
                    poster={video.thumbnail ?? undefined}
                    title={video.title || `Event video ${index + 1}`}
                    controls
                    playsInline
                    preload="metadata"
                    className="h-full w-full rounded-none bg-slate-900"
                  />
                </div>
              ) : embed ? (
                <div className="aspect-video">
                  <iframe
                    src={embed}
                    title={video.title || `Event video ${index + 1}`}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                </div>
              ) : (
                <a
                  href={video.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex aspect-video flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#003d7a] to-[#0055b8] text-white"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15">
                    <Play size={24} />
                  </span>
                  <span className="text-sm font-bold">Open video</span>
                </a>
              )}
              <div className="p-5">
                {video.title && (
                  <h3 className="text-base font-black text-slate-900">{video.title}</h3>
                )}
                {direct ? (
                  <p className="mt-1 text-xs text-slate-500">
                    Uploaded video &middot; {formatShortPrice(0)}
                  </p>
                ) : (
                  <a
                    href={video.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-[#0055b8] hover:underline"
                  >
                    Watch video
                    <ArrowRight size={14} />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function RegistrationCard({
  event,
  registrationOpen,
}: {
  event: Event;
  registrationOpen: boolean;
}) {
  const registration = event.registration;
  const pricingSummary = getEventPricingSummary(event);

  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#003d7a] to-[#0055b8] p-6 text-white shadow-xl">
      <div className="flex items-center gap-2">
        <Ticket size={18} />
        <h2 className="text-lg font-black">Registration</h2>
      </div>

      {registration ? (
        <>
          <div className="mt-4">
            <p className="text-3xl font-black">{formatPrice(
              pricingSummary?.amount ?? registration.fee,
              pricingSummary?.currency ?? registration.currency,
            )}</p>
            {pricingSummary?.enabled && (
              <p className="mt-1 text-xs text-blue-200 uppercase tracking-wider">
                {categoryLabel(pricingSummary.category)} price
              </p>
            )}
            {!pricingSummary?.enabled && registration.currency && (
              <p className="mt-1 text-xs text-blue-200 uppercase tracking-wider">
                Registration fee
              </p>
            )}
          </div>
          {registration.includes.length > 0 && (
            <ul className="mt-4 space-y-2 text-sm text-blue-100">
              {registration.includes.map((item, index) => (
                <li key={`${index}-${item}`} className="flex gap-2">
                  <Check size={16} className="mt-0.5 shrink-0 text-white/70" />
                  {item}
                </li>
              ))}
            </ul>
          )}
          {registration.deadline && (
            <p className="mt-4 flex items-center gap-2 text-sm text-blue-100">
              <Clock size={16} className="shrink-0" />
              Deadline: {formatLongDate(registration.deadline, event.timezone)}
            </p>
          )}
        </>
      ) : (
        <p className="mt-4 text-sm text-blue-100">
          No registration is required for this event.
        </p>
      )}

      <div className="mt-6">
        {event.status === "cancelled" ? (
          <p className="rounded-xl bg-white/10 px-4 py-3 text-sm font-bold">
            This event has been cancelled.
          </p>
        ) : registrationOpen ? (
          registration?.registrationUrl ? (
            <>
              <a
                href={registration.registrationUrl}
                target="_blank"
                rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/20"
              >
                External registration
                <ExternalLink size={16} />
              </a>
              <Link
                href={`/events/${event.id}/register`}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-[#0055b8] transition hover:bg-blue-50"
              >
                Register now
                <ArrowRight size={16} />
              </Link>
            </>
          ) : (
            <Link
              href={`/events/${event.id}/register`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-[#0055b8] transition hover:bg-blue-50"
            >
              Register now
              <ArrowRight size={16} />
            </Link>
          )
        ) : (
          <Link
            href="/contact"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-black text-[#0055b8] transition hover:bg-blue-50"
          >
            {registration ? "Registration closed" : "Contact us"}
            <ArrowRight size={16} />
          </Link>
        )}
      </div>

      {registration && !registrationOpen && event.status !== "cancelled" && (
        <p className="mt-3 text-center text-xs text-blue-100">
          The registration deadline has passed. Contact us if you still need to
          attend.
        </p>
      )}
    </div>
  );
}

export default function EventDetailPage() {
  const params = useParams<{ id: string | string[] }>();
  const id = Array.isArray(params?.id) ? params.id[0] : params?.id;

  type EventResult =
    | { type: "ready"; event: Event }
    | { type: "missing" }
    | { type: "private" }
    | { type: "error" };

  const [event, setEvent] = useState<Event | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [reloadToken, setReloadToken] = useState(0);

  const fetchEvent = useCallback(async (eventId: string): Promise<EventResult> => {
    try {
      const snapshot = await getDoc(doc(db, "events", eventId));

      if (!snapshot.exists()) return { type: "missing" };

      const normalized = eventFromData(snapshot.data(), snapshot.id);

      if (!isPromotableEvent(normalized)) return { type: "private" };

      return { type: "ready", event: normalized };
    } catch (error) {
      console.error("Error loading event:", error);
      return { type: "error" };
    }
  }, []);

  useEffect(() => {
    if (!id) return;

    let cancelled = false;

    void (async () => {
      const result = await fetchEvent(id);
      if (cancelled) return;
      setEvent(result.type === "ready" ? result.event : null);
      setLoadState(result.type);
    })();

    return () => {
      cancelled = true;
    };
  }, [id, reloadToken, fetchEvent]);

  useEffect(() => {
    document.title = event ? `${event.title} | FBM School` : "Events | FBM School";
  }, [event]);

  const now = useMemo(() => new Date(), []);

  const orderedImages = useMemo(
    () => (event ? [...event.images].sort((a, b) => a.order - b.order) : []),
    [event],
  );

  const paragraphs = useMemo(
    () => (event ? splitDescription(event.description) : []),
    [event],
  );

  const aboutParagraphs = paragraphs.slice(1);

  const registrationOpen = useMemo(() => {
    if (!event?.registration || event.status === "cancelled") return false;
    const deadline = event.registration.deadline;
    return !deadline || deadline.toMillis() > now.getTime();
  }, [event, now]);

  const cover = orderedImages[0];
  const pricingSummary = event ? getEventPricingSummary(event) : null;
  const isCancelled = event?.status === "cancelled";
  const isCompleted = event?.status === "completed";
  const currentState: LoadState = id ? loadState : "missing";

  if (currentState === "loading") {
    return (
      <div className="min-h-screen bg-[#FFFDF9]">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="h-8 w-44 animate-pulse rounded-full bg-slate-200" />
          <div className="mt-8 grid gap-10 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <div className="h-[320px] animate-pulse rounded-3xl bg-slate-200" />
              <div className="h-48 animate-pulse rounded-3xl bg-white ring-1 ring-slate-100" />
              <div className="h-72 animate-pulse rounded-3xl bg-white ring-1 ring-slate-100" />
            </div>
            <div className="h-96 animate-pulse rounded-3xl bg-white ring-1 ring-slate-100" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (currentState === "missing") {
    return (
      <div className="min-h-screen bg-[#FFFDF9]">
        <Navbar />
        <main className="mx-auto flex max-w-3xl flex-col items-center px-4 py-24 text-center sm:px-6 lg:px-8">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white text-[#0055b8] shadow-lg ring-1 ring-slate-100">
            <CalendarDays size={28} />
          </span>
          <h1 className="mt-6 text-3xl font-black text-slate-900 sm:text-4xl">
            Event not found
          </h1>
          <p className="mt-4 max-w-md text-slate-600">
            This event may have been removed or unpublished, or the link may be
            incorrect.
          </p>
          <Link
            href="/events"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
          >
            <ArrowLeft size={16} />
            Browse all events
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  if (currentState === "private") {
    return (
      <div className="min-h-screen bg-[#FFFDF9]">
        <Navbar />
        <main className="mx-auto flex max-w-3xl flex-col items-center px-4 py-24 text-center sm:px-6 lg:px-8">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white text-[#0055b8] shadow-lg ring-1 ring-slate-100">
            <LockIcon />
          </span>
          <h1 className="mt-6 text-3xl font-black text-slate-900 sm:text-4xl">
            This event is not publicly available
          </h1>
          <p className="mt-4 max-w-md text-slate-600">
            It may still be a draft, or its publication status may have changed.
            If you expected to see it, please contact us.
          </p>
          <Link
            href="/events"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
          >
            <ArrowLeft size={16} />
            Browse all events
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  if (currentState === "error") {
    return (
      <div className="min-h-screen bg-[#FFFDF9]">
        <Navbar />
        <main className="mx-auto flex max-w-3xl flex-col items-center px-4 py-24 text-center sm:px-6 lg:px-8">
          <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white text-red-600 shadow-lg ring-1 ring-slate-100">
            <AlertTriangle size={28} />
          </span>
          <h1 className="mt-6 text-3xl font-black text-slate-900 sm:text-4xl">
            We could not load this event
          </h1>
          <p className="mt-4 max-w-md text-slate-600">
            Something went wrong while fetching the event. Please try again in a
            moment.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
              setLoadState("loading");
              setEvent(null);
              setReloadToken((token) => token + 1);
            }}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
            >
              Try again
            </button>
            <Link
              href="/events"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Browse all events
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!event) return null;

  return (
    <div className="min-h-screen bg-[#FFFDF9]">
      <Navbar />

      {isCancelled && (
        <div className="bg-red-600 text-white">
          <div className="mx-auto flex max-w-7xl items-start gap-3 px-4 py-3 text-sm sm:px-6 lg:px-8">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <p>
              <strong>This event has been cancelled.</strong> Please check back for
              updates or contact us if you have questions.
            </p>
          </div>
        </div>
      )}

      <header className="relative isolate overflow-hidden bg-[#003d7a]">
        <div className="absolute inset-0 bg-gradient-to-br from-[#003d7a] via-[#0055b8] to-[#3b82f6]" />
        {cover?.url && (
          <img
            src={cover.url}
            alt={cover.alt || event.title}
            className="absolute inset-0 h-full w-full object-cover opacity-60"
            onError={(imageError) => {
              imageError.currentTarget.style.display = "none";
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#003d7a] via-[#003d7a]/55 to-[#003d7a]/25" />
        <div
          className="absolute inset-0 opacity-[0.12]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
            backgroundSize: "22px 22px",
          }}
        />

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <Link
            href="/events"
            className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur transition hover:bg-white/20"
          >
            <ArrowLeft size={16} />
            All events
          </Link>

          <div className="mt-8 max-w-4xl">
            <div className="flex flex-wrap items-center gap-2">
              {event.category && (
                <span className="rounded-full bg-white/95 px-3 py-1 text-xs font-bold text-slate-700">
                  {event.category}
                </span>
              )}
              {event.featured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#ffd966] px-3 py-1 text-xs font-bold text-[#003d7a]">
                  <Sparkles size={12} /> Featured
                </span>
              )}
              {isCancelled && (
                <span className="rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
                  Cancelled
                </span>
              )}
              {isCompleted && (
                <span className="rounded-full bg-slate-900/60 px-3 py-1 text-xs font-bold text-white ring-1 ring-white/20">
                  Completed
                </span>
              )}
              {!isCancelled &&
                !isCompleted &&
                event.startDate &&
                event.startDate.toMillis() > now.getTime() && (
                  <span className="rounded-full bg-emerald-400 px-3 py-1 text-xs font-bold text-emerald-950">
                    Upcoming
                  </span>
                )}
            </div>

            <h1 className="mt-5 text-4xl font-black leading-tight text-white sm:text-5xl lg:text-6xl">
              {event.title}
            </h1>

            {paragraphs[0] && (
              <p className="mt-5 max-w-3xl line-clamp-3 text-lg leading-relaxed text-blue-100">
                {paragraphs[0]}
              </p>
            )}

            <div className="mt-8 flex flex-col gap-3 text-sm font-medium text-blue-100 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-3">
              <span className="inline-flex items-center gap-2">
                <CalendarDays size={18} className="text-[#ffd966]" />
                {formatDateRange(event)}
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock size={18} className="text-[#ffd966]" />
                {formatTime(event.time)}
                {event.timezone && <span className="text-blue-200">({event.timezone})</span>}
              </span>
              <span className="inline-flex items-center gap-2">
                <MapPin size={18} className="text-[#ffd966]" />
                {event.location || "Location TBA"}
              </span>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-3">
          <div className="space-y-10 lg:col-span-2">
            {aboutParagraphs.length > 0 && (
              <section className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-slate-100 sm:p-10">
                <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
                  About this event
                </h2>
                <div className="mt-6 space-y-5 text-base leading-8 text-slate-600">
                  {aboutParagraphs.map((paragraph, index) => (
                    <p key={index} className="whitespace-pre-line">
                      {paragraph}
                    </p>
                  ))}
                </div>
              </section>
            )}

            {event.theme && (
              <section className="relative overflow-hidden rounded-3xl bg-[#003d7a] p-8 text-white shadow-xl sm:p-12">
                <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
                <p className="text-xs font-black uppercase tracking-[0.25em] text-[#ffd966]">
                  Event theme
                </p>
                <h2 className="mt-4 max-w-2xl text-3xl font-black sm:text-4xl">
                  {event.theme.title}
                </h2>
                {event.theme.scripture && (
                  <blockquote className="mt-6 max-w-3xl border-l-4 border-[#ffd966] pl-5 text-lg italic leading-8 text-blue-100">
                    “{event.theme.scripture}
                    {event.theme.reference && (
                      <span className="not-italic text-white">
                        {" "}
                        — {event.theme.reference}
                      </span>
                    )}
                  </blockquote>
                )}
              </section>
            )}

            {(event.activities.length > 0 ||
              event.competitions.length > 0 ||
              event.speakers.length > 0 ||
              event.whatToBring.length > 0) && (
              <section className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-slate-100 sm:p-10">
                <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
                  What to expect
                </h2>
                <div className="mt-6 grid gap-5 md:grid-cols-2">
                  <ListCard
                    icon={Sparkles}
                    title="Activities"
                    items={event.activities}
                  />
                  <ListCard
                    icon={Trophy}
                    title="Competitions"
                    items={event.competitions}
                  />
                  <ListCard icon={Users} title="Speakers" items={event.speakers} />
                  <ListCard
                    icon={Backpack}
                    title="What to bring"
                    items={event.whatToBring}
                  />
                </div>
              </section>
            )}

            <Gallery images={orderedImages} />

            <Videos videos={event.videos} />

            <section className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-slate-100 sm:p-10">
              <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
                Contacts
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Get in touch with the team if you have questions about this
                event.
              </p>

              {event.contacts.length > 0 ? (
                <div className="mt-6 grid gap-4 md:grid-cols-2">
                  {event.contacts.map((contact, index) => (
                    <div
                      key={`${contact.name ?? "contact"}-${index}`}
                      className="rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-100"
                    >
                      {contact.name && (
                        <h3 className="font-black text-slate-900">
                          {contact.name}
                        </h3>
                      )}
                      {contact.phone && (
                        <a
                          href={`tel:${contact.phone.replace(/\s+/g, "")}`}
                          className="mt-2 flex items-center gap-2 text-sm font-semibold text-[#0055b8] hover:underline"
                        >
                          <Phone size={16} />
                          {contact.phone}
                        </a>
                      )}
                      {contact.email && (
                        <a
                          href={`mailto:${contact.email}`}
                          className="mt-1 flex items-center gap-2 text-sm font-semibold text-[#0055b8] hover:underline"
                        >
                          <Mail size={16} />
                          {contact.email}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <Link
                  href="/contact"
                  className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
                >
                  Contact the team
                  <ArrowRight size={16} />
                </Link>
              )}
            </section>
          </div>

          <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
            <div className="rounded-3xl bg-white p-6 shadow-xl ring-1 ring-slate-100">
              <h2 className="text-lg font-black text-slate-900">Event details</h2>
              <dl className="mt-5 space-y-4">
                <Fact icon={CalendarDays} label="Date">
                  {formatDateRange(event)}
                </Fact>
                <Fact icon={Clock} label="Time">
                  {formatTime(event.time)}
                  {event.timezone ? ` · ${event.timezone}` : ""}
                </Fact>
                {event.arrivalDate && (
                  <Fact icon={CalendarDays} label="Arrival">
                    {formatLongDate(event.arrivalDate, event.timezone)}
                  </Fact>
                )}
                <Fact icon={MapPin} label="Location">
                  {event.location || "Location TBA"}
                  {event.address && (
                    <span className="block text-slate-500">{event.address}</span>
                  )}
                </Fact>
                <Fact icon={Ticket} label="Fee">
                  {pricingSummary ? (
                    <>
                      {formatPrice(pricingSummary.amount, pricingSummary.currency)}
                      {pricingSummary.enabled && (
                        <span className="ml-2 text-xs font-bold text-blue-200 uppercase tracking-wider">
                          {categoryLabel(pricingSummary.category)}
                        </span>
                      )}
                    </>
                  ) : (
                    formatPrice(0)
                  )}
                </Fact>
                {event.registration?.deadline && (
                  <Fact icon={Clock} label="Registration deadline">
                    {formatLongDate(event.registration.deadline, event.timezone)}
                  </Fact>
                )}
              </dl>
            </div>

            <RegistrationCard
              event={event}
              registrationOpen={registrationOpen}
            />

            <div className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-slate-100">
              <h2 className="text-lg font-black text-slate-900">Questions?</h2>
              <p className="mt-2 text-sm text-slate-600">
                Reach out and we will be happy to help you plan for the event.
              </p>
              <Link
                href="/contact"
                className="mt-4 inline-flex items-center gap-2 text-sm font-black text-[#0055b8] hover:underline"
              >
                Contact us
                <ArrowRight size={16} />
              </Link>
            </div>
          </aside>
        </div>

        <section className="mt-16 rounded-3xl bg-gradient-to-r from-[#003d7a] to-[#0055b8] p-8 text-white shadow-xl sm:p-12">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div>
              <h2 className="text-2xl font-black sm:text-3xl">Explore more events</h2>
              <p className="mt-2 max-w-xl text-blue-100">
                Discover other gatherings, conferences, and celebrations at FBM
                School.
              </p>
            </div>
            <Link
              href="/events"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-black text-[#0055b8] transition-colors hover:bg-blue-50"
            >
              Browse all events
              <ArrowRight size={18} />
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

function LockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-7 w-7"
      aria-hidden
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}