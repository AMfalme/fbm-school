"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import AdminSidebar from "../../components/AdminSidebar";
import { auth, db } from "../../lib/firebase";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  Timestamp,
  updateDoc,
  type DocumentSnapshot,
} from "firebase/firestore";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  AlertCircle,
  CalendarIcon,
  Clock,
  Edit2,
  Image as ImageIcon,
  MapPin,
  Plus,
  Trash2,
  Video,
  X,
} from "lucide-react";
import type {
  Event,
  EventContact,
  EventImage,
  EventPricing,
  EventRegistration,
  EventStatus,
  EventTheme,
  EventVideo,
} from "../../lib/events";
import type { PricingCategory } from "../../lib/pricing";

const DEFAULT_TIMEZONE = "Africa/Nairobi";
const DEFAULT_CURRENCY = "KES";

const INPUT_CLASS =
  "w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 disabled:cursor-not-allowed disabled:opacity-60";

const ERROR_BORDER_CLASS = "border-red-300 focus:border-red-500 focus:ring-red-500/20";

const LABEL_CLASS = "mb-2 block text-sm font-bold text-slate-700";

const ERROR_CLASS = "mt-1 text-xs font-medium text-red-600";

const BUTTON_SECONDARY_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

const BUTTON_PRIMARY_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a] disabled:cursor-not-allowed disabled:opacity-50";

interface EventFormRegistration {
  fee: string;
  currency: string;
  includes: string[];
  registrationUrl: string;
  deadline: string;
}

interface EventFormState {
  title: string;
  description: string;
  category: string;
  startDate: string;
  endDate: string;
  arrivalDate: string;
  time: string;
  timezone: string;
  location: string;
  address: string;
  theme: EventTheme;
  registrationEnabled: boolean;
  registration: EventFormRegistration;
  pricingEnabled: boolean;
  pricingDefaultCategory: PricingCategory;
  pricingLocalPrice: string;
  pricingLocalCurrency: string;
  pricingLocalCountries: string;
  pricingLocalAllCountries: boolean;
  pricingInternationalPrice: string;
  pricingInternationalCurrency: string;
  pricingInternationalCountries: string;
  pricingInternationalAllCountries: boolean;
  activities: string[];
  competitions: string[];
  speakers: string[];
  whatToBring: string[];
  contacts: EventContact[];
  images: EventImage[];
  videos: EventVideo[];
  featured: boolean;
  published: boolean;
  status: EventStatus;
}

type FormErrors = Record<string, string | undefined>;

type StringListKey = "activities" | "competitions" | "speakers" | "whatToBring";

const createId = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const isTimestamp = (value: unknown): value is Timestamp =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { toDate?: unknown }).toDate === "function";

const toTimestampOrNull = (value: unknown): Timestamp | null => {
  if (isTimestamp(value)) return value;
  if (value instanceof Date) return Timestamp.fromDate(value);
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return Timestamp.fromDate(parsed);
  }
  return null;
};

const normalizeStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

const normalizeImage = (value: unknown, index: number, fallbackId: string): EventImage => {
  if (!value || typeof value !== "object") {
    return { id: fallbackId, url: "", caption: "", alt: "", order: index };
  }
  const image = value as Partial<EventImage>;
  return {
    id: typeof image.id === "string" && image.id ? image.id : fallbackId,
    url: typeof image.url === "string" ? image.url : "",
    caption: typeof image.caption === "string" ? image.caption : "",
    alt: typeof image.alt === "string" ? image.alt : "",
    order: typeof image.order === "number" && Number.isFinite(image.order) ? image.order : index,
  };
};

const normalizeVideo = (value: unknown, index: number, fallbackId: string): EventVideo => {
  if (!value || typeof value !== "object") {
    return { id: fallbackId, title: "", url: "", provider: "other", order: index };
  }
  const video = value as Partial<EventVideo>;
  const provider =
    video.provider === "youtube" || video.provider === "vimeo" || video.provider === "other"
      ? video.provider
      : "other";
  return {
    id: typeof video.id === "string" && video.id ? video.id : fallbackId,
    title: typeof video.title === "string" ? video.title : "",
    url: typeof video.url === "string" ? video.url : "",
    thumbnail: typeof video.thumbnail === "string" ? video.thumbnail : undefined,
    provider,
    order: typeof video.order === "number" && Number.isFinite(video.order) ? video.order : index,
  };
};

const normalizeContact = (value: unknown): EventContact => {
  if (!value || typeof value !== "object") {
    return { phone: "" };
  }
  const contact = value as Partial<EventContact>;
  return {
    name: typeof contact.name === "string" ? contact.name : undefined,
    phone: typeof contact.phone === "string" ? contact.phone : "",
    email: typeof contact.email === "string" ? contact.email : undefined,
  };
};

const normalizeTheme = (value: unknown): EventTheme | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const theme = value as Partial<EventTheme>;
  const title = typeof theme.title === "string" ? theme.title : "";
  const scripture = typeof theme.scripture === "string" ? theme.scripture : undefined;
  const reference = typeof theme.reference === "string" ? theme.reference : undefined;
  if (!title && !scripture && !reference) return undefined;
  return {
    title,
    ...(scripture ? { scripture } : {}),
    ...(reference ? { reference } : {}),
  };
};

const normalizeRegistration = (value: unknown): EventRegistration | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const registration = value as Partial<EventRegistration>;
  const fee =
    typeof registration.fee === "number" && Number.isFinite(registration.fee)
      ? registration.fee
      : Number(registration.fee) || 0;
  const deadline = toTimestampOrNull(registration.deadline);
  return {
    fee,
    currency:
      typeof registration.currency === "string" && registration.currency
        ? registration.currency
        : DEFAULT_CURRENCY,
    includes: normalizeStringArray(registration.includes),
    ...(typeof registration.registrationUrl === "string" && registration.registrationUrl
      ? { registrationUrl: registration.registrationUrl }
      : {}),
    ...(deadline ? { deadline } : {}),
  };
};

const isEventStatus = (value: unknown): value is EventStatus =>
  value === "draft" || value === "published" || value === "completed" || value === "cancelled";

const documentToEvent = (document: DocumentSnapshot): Event => {
  const data = (document.data() ?? {}) as Record<string, unknown>;
  const legacyDate = toTimestampOrNull(data.date);
  const startDate = toTimestampOrNull(data.startDate) ?? legacyDate;
  const endDate = toTimestampOrNull(data.endDate) ?? startDate;
  const arrivalDate = toTimestampOrNull(data.arrivalDate);
  const legacyImage = typeof data.image === "string" ? data.image : "";
  const rawImages = Array.isArray(data.images) ? data.images : null;
  const images =
    rawImages && rawImages.length > 0
      ? rawImages.map((image, index) =>
          normalizeImage(image, index, `${document.id}-image-${index}`),
        )
      : legacyImage
        ? [{ id: `${document.id}-image`, url: legacyImage, caption: "", alt: "", order: 0 }]
        : [];
  const videos = Array.isArray(data.videos)
    ? data.videos.map((video, index) =>
        normalizeVideo(video, index, `${document.id}-video-${index}`),
      )
    : [];
  const contacts = Array.isArray(data.contacts)
    ? data.contacts.map((contact) => normalizeContact(contact))
    : [];
  const status = isEventStatus(data.status)
    ? data.status
    : data.published === false
      ? "draft"
      : "published";
  const published = typeof data.published === "boolean" ? data.published : status === "published";

  return {
    id: document.id,
    title: typeof data.title === "string" ? data.title : "",
    description: typeof data.description === "string" ? data.description : "",
    category: typeof data.category === "string" ? data.category : "",
    startDate,
    endDate,
    arrivalDate,
    time: typeof data.time === "string" ? data.time : "",
    timezone: typeof data.timezone === "string" && data.timezone ? data.timezone : DEFAULT_TIMEZONE,
    location: typeof data.location === "string" ? data.location : "",
    address: typeof data.address === "string" ? data.address : undefined,
    theme: normalizeTheme(data.theme),
    registration: normalizeRegistration(data.registration),
    activities: normalizeStringArray(data.activities),
    competitions: normalizeStringArray(data.competitions),
    speakers: normalizeStringArray(data.speakers),
    whatToBring: normalizeStringArray(data.whatToBring),
    contacts,
    images,
    videos,
    featured: data.featured === true,
    published,
    status,
    createdAt: toTimestampOrNull(data.createdAt),
    updatedAt: toTimestampOrNull(data.updatedAt),
  };
};

const toDateInputValue = (
  timestamp: Timestamp | null | undefined,
  timezone = DEFAULT_TIMEZONE,
): string => {
  if (!timestamp) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(timestamp.toDate());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const createEmptyForm = (): EventFormState => ({
  title: "",
  description: "",
  category: "",
  startDate: "",
  endDate: "",
  arrivalDate: "",
  time: "",
  timezone: DEFAULT_TIMEZONE,
  location: "",
  address: "",
  theme: { title: "", scripture: "", reference: "" },
  registrationEnabled: false,
  registration: {
    fee: "0",
    currency: DEFAULT_CURRENCY,
    includes: [],
    registrationUrl: "",
    deadline: "",
  },
  pricingEnabled: false,
  pricingDefaultCategory: "local",
  pricingLocalPrice: "",
  pricingLocalCurrency: DEFAULT_CURRENCY,
  pricingLocalCountries: "KE",
  pricingLocalAllCountries: false,
  pricingInternationalPrice: "",
  pricingInternationalCurrency: "USD",
  pricingInternationalCountries: "ALL",
  pricingInternationalAllCountries: true,
  activities: [],
  competitions: [],
  speakers: [],
  whatToBring: [],
  contacts: [],
  images: [],
  videos: [],
  featured: false,
  published: false,
  status: "draft",
});

const eventToForm = (event: Event): EventFormState => ({
  title: event.title,
  description: event.description,
  category: event.category,
  startDate: toDateInputValue(event.startDate, event.timezone),
  endDate: toDateInputValue(event.endDate ?? event.startDate, event.timezone),
  arrivalDate: toDateInputValue(event.arrivalDate, event.timezone),
  time: event.time ?? "",
  timezone: event.timezone || DEFAULT_TIMEZONE,
  location: event.location,
  address: event.address ?? "",
  theme: event.theme
    ? {
        title: event.theme.title,
        scripture: event.theme.scripture ?? "",
        reference: event.theme.reference ?? "",
      }
    : { title: "", scripture: "", reference: "" },
  registrationEnabled: Boolean(event.registration),
  registration: {
    fee: event.registration ? String(event.registration.fee) : "0",
    currency: event.registration?.currency || DEFAULT_CURRENCY,
    includes: event.registration?.includes ?? [],
    registrationUrl: event.registration?.registrationUrl ?? "",
    deadline: toDateInputValue(event.registration?.deadline, event.timezone),
  },
  pricingEnabled: Boolean(
    event.registration?.pricing?.enabled ?? false,
  ),
  pricingDefaultCategory:
    event.registration?.pricing?.defaultCategory === "international"
      ? "international"
      : "local",
  pricingLocalPrice: String(
    event.registration?.pricing?.tiers?.local?.price ?? "",
  ),
  pricingLocalCurrency:
    event.registration?.pricing?.tiers?.local?.currency ?? DEFAULT_CURRENCY,
  pricingLocalCountries:
    event.registration?.pricing?.tiers?.local?.scope?.kind === "eligible"
      ? event.registration.pricing.tiers.local.scope.entries.join(", ")
      : "",
  pricingLocalAllCountries:
    event.registration?.pricing?.tiers?.local?.scope?.kind === "all",
  pricingInternationalPrice: String(
    event.registration?.pricing?.tiers?.international?.price ?? "",
  ),
  pricingInternationalCurrency:
    event.registration?.pricing?.tiers?.international?.currency ?? "USD",
  pricingInternationalCountries:
    event.registration?.pricing?.tiers?.international?.scope?.kind ===
    "eligible"
      ? event.registration.pricing.tiers.international.scope.entries.join(
          ", ",
        )
      : "",
  pricingInternationalAllCountries:
    event.registration?.pricing?.tiers?.international?.scope?.kind === "all",
  activities: [...event.activities],
  competitions: [...event.competitions],
  speakers: [...event.speakers],
  whatToBring: [...event.whatToBring],
  contacts: event.contacts.map((contact) => ({
    name: contact.name ?? "",
    phone: contact.phone,
    email: contact.email ?? "",
  })),
  images: event.images.map((image) => ({ ...image })),
  videos: event.videos.map((video) => ({ ...video })),
  featured: event.featured,
  published: event.published,
  status: event.status,
});

const toTimestamp = (
  date: string,
  time: string,
  timezone = DEFAULT_TIMEZONE,
): Timestamp | null => {
  if (!date) return null;
  const normalizedTime = /^\d{2}:\d{2}$/.test(time) ? time : "00:00";
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = normalizedTime.split(":").map(Number);
  if (![year, month, day, hours, minutes].every(Number.isFinite)) return null;

  // Convert the selected wall-clock time in the chosen IANA timezone to UTC.
  const target = Date.UTC(year, month - 1, day, hours, minutes);
  let utcValue = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(utcValue));
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
    const represented = Date.UTC(
      get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"),
    );
    const correction = target - represented;
    utcValue += correction;
    if (correction === 0) break;
  }
  const value = new Date(utcValue);
  return Number.isNaN(value.getTime()) ? null : Timestamp.fromDate(value);
};

const isValidUrl = (value: string): boolean => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

const isNonEmpty = (value: string | undefined): boolean => Boolean(value && value.trim());

const cleanStringList = (items: string[]): string[] =>
  items.map((item) => item.trim()).filter((item) => item.length > 0);

const buildImages = (images: EventImage[]): EventImage[] =>
  images
    .filter((image) => isNonEmpty(image.url))
    .map((image) => ({
      id: image.id || createId(),
      url: image.url.trim(),
      ...(isNonEmpty(image.caption) ? { caption: image.caption?.trim() } : {}),
      ...(isNonEmpty(image.alt) ? { alt: image.alt?.trim() } : {}),
      order: Number.isFinite(image.order) ? image.order : 0,
    }))
    .sort((a, b) => a.order - b.order);

const buildVideos = (videos: EventVideo[]): EventVideo[] =>
  videos
    .filter((video) => isNonEmpty(video.url))
    .map((video) => ({
      id: video.id || createId(),
      title: video.title.trim(),
      url: video.url.trim(),
      ...(isNonEmpty(video.thumbnail) ? { thumbnail: video.thumbnail?.trim() } : {}),
      provider: video.provider,
      ...(video.source ? { source: video.source } : {}),
      order: Number.isFinite(video.order) ? video.order : 0,
    }))
    .sort((a, b) => a.order - b.order);

const buildContacts = (contacts: EventContact[]): EventContact[] =>
  contacts
    .filter(
      (contact) =>
        isNonEmpty(contact.name) || isNonEmpty(contact.phone) || isNonEmpty(contact.email),
    )
    .map((contact) => {
      const built: EventContact = { phone: contact.phone.trim() };
      if (isNonEmpty(contact.name)) built.name = contact.name?.trim();
      if (isNonEmpty(contact.email)) built.email = contact.email?.trim();
      return built;
    });

const buildTheme = (theme: EventTheme): EventTheme | undefined => {
  const title = theme.title?.trim() ?? "";
  const scripture = theme.scripture?.trim() ?? "";
  const reference = theme.reference?.trim() ?? "";
  if (!title && !scripture && !reference) return undefined;
  return {
    title,
    ...(scripture ? { scripture } : {}),
    ...(reference ? { reference } : {}),
  };
};

const buildRegistration = (
  registration: EventFormRegistration,
  timezone: string,
  pricingEnabled: boolean,
  pricingDefaultCategory: PricingCategory,
  pricingLocalPrice: string,
  pricingLocalCurrency: string,
  pricingLocalCountries: string,
  pricingLocalAllCountries: boolean,
  pricingInternationalPrice: string,
  pricingInternationalCurrency: string,
  pricingInternationalCountries: string,
  pricingInternationalAllCountries: boolean,
): EventRegistration => {
  const built: EventRegistration = {
    fee: Number(registration.fee),
    currency: registration.currency.trim() || DEFAULT_CURRENCY,
    includes: cleanStringList(registration.includes),
  };
  if (isNonEmpty(registration.registrationUrl)) {
    built.registrationUrl = registration.registrationUrl.trim();
  }
  if (registration.deadline) {
    const deadline = toTimestamp(registration.deadline, "", timezone);
    if (deadline) built.deadline = deadline;
  }

  if (pricingEnabled) {
    built.pricing = {
      enabled: true,
      defaultCategory: pricingDefaultCategory,
      tiers: {
        local: {
          price: Number(pricingLocalPrice) || 0,
          currency: pricingLocalCurrency.trim() || DEFAULT_CURRENCY,
          scope: pricingLocalAllCountries
            ? { kind: "all" as const }
            : {
                kind: "eligible" as const,
                entries: pricingLocalCountries
                  .split(",")
                  .map((c) => c.trim().toUpperCase())
                  .filter(Boolean),
              },
        },
        international: {
          price: Number(pricingInternationalPrice) || 0,
          currency: pricingInternationalCurrency.trim() || "USD",
          scope: pricingInternationalAllCountries
            ? { kind: "all" as const }
            : {
                kind: "eligible" as const,
                entries: pricingInternationalCountries
                  .split(",")
                  .map((c) => c.trim().toUpperCase())
                  .filter(Boolean),
              },
        },
      },
    };
  }

  return built;
};

const buildEventData = (
  form: EventFormState,
  existing: Event | null,
): Record<string, unknown> => {
  const startTimestamp = toTimestamp(form.startDate, form.time, form.timezone);
  const endTimestamp = toTimestamp(form.endDate || form.startDate, form.time, form.timezone);
  const arrivalTimestamp = form.arrivalDate ? toTimestamp(form.arrivalDate, "", form.timezone) : null;
  const theme = buildTheme(form.theme);
  const registration = form.registrationEnabled
    ? buildRegistration(
        form.registration,
        form.timezone,
        form.pricingEnabled,
        form.pricingDefaultCategory,
        form.pricingLocalPrice,
        form.pricingLocalCurrency,
        form.pricingLocalCountries,
        form.pricingLocalAllCountries,
        form.pricingInternationalPrice,
        form.pricingInternationalCurrency,
        form.pricingInternationalCountries,
        form.pricingInternationalAllCountries,
      )
    : undefined;

  return {
    title: form.title.trim(),
    description: form.description.trim(),
    category: form.category.trim(),
    startDate: startTimestamp,
    endDate: endTimestamp,
    arrivalDate: arrivalTimestamp,
    time: form.time,
    timezone: form.timezone,
    location: form.location.trim(),
    address: form.address.trim(),
    activities: cleanStringList(form.activities),
    competitions: cleanStringList(form.competitions),
    speakers: cleanStringList(form.speakers),
    whatToBring: cleanStringList(form.whatToBring),
    contacts: buildContacts(form.contacts),
    images: buildImages(form.images),
    videos: buildVideos(form.videos),
    featured: form.featured,
    published: form.status !== "draft",
    status: form.status,
    ...(theme ? { theme } : {}),
    ...(registration ? { registration } : {}),
    createdAt: existing?.createdAt ?? Timestamp.now(),
    updatedAt: Timestamp.now(),
  };
};

const validateEventForm = (form: EventFormState): FormErrors => {
  const errors: FormErrors = {};

  if (!form.title.trim()) errors.title = "Event title is required.";
  if (!form.description.trim()) errors.description = "Description is required.";
  if (!form.startDate) errors.startDate = "Start date is required.";
  if (!form.location.trim()) errors.location = "Location is required.";

  if (form.endDate && form.startDate && form.endDate < form.startDate) {
    errors.endDate = "End date cannot be before the start date.";
  }

  const fee = Number(form.registration.fee);
  if (form.registrationEnabled &&
      (form.registration.fee.trim() === "" || !Number.isFinite(fee) || fee < 0)) {
    errors.fee = "Registration fee must be a valid non-negative number.";
  }

  if (
    form.registrationEnabled && isNonEmpty(form.registration.registrationUrl) &&
    !isValidUrl(form.registration.registrationUrl.trim())
  ) {
    errors.registrationUrl = "Enter a valid http:// or https:// URL.";
  }

  form.images.forEach((image, index) => {
    if (!isNonEmpty(image.url)) return;
    if (!isValidUrl(image.url.trim())) {
      errors[`images.${index}`] = "Enter a valid http:// or https:// image URL.";
    }
  });

  form.videos.forEach((video, index) => {
    const hasContent =
      isNonEmpty(video.title) ||
      isNonEmpty(video.url) ||
      isNonEmpty(video.thumbnail) ||
      video.provider !== "other";
    if (!hasContent) return;
    if (!isNonEmpty(video.url)) {
      errors[`videos.${index}`] = "Video URL is required.";
    } else if (!isValidUrl(video.url.trim())) {
      errors[`videos.${index}`] = "Enter a valid http:// or https:// video URL.";
    }
    if (isNonEmpty(video.thumbnail) && !isValidUrl(video.thumbnail?.trim() ?? "")) {
      errors[`videos.${index}`] = "Enter a valid http:// or https:// thumbnail URL.";
    }
  });

  if (form.pricingEnabled) {
    const localPrice = Number(form.pricingLocalPrice);
    if (
      form.pricingLocalPrice.trim() === "" ||
      !Number.isFinite(localPrice) ||
      localPrice < 0
    ) {
      errors.pricingLocalPrice = "Local price must be a valid non-negative number.";
    }
    if (
      !form.pricingLocalCurrency.trim() ||
      !/^[A-Z]{3}$/.test(form.pricingLocalCurrency.trim())
    ) {
      errors.pricingLocalCurrency = "Local currency must be a 3-letter code (e.g. KES).";
    }
    if (!form.pricingLocalAllCountries && !form.pricingLocalCountries.trim()) {
      errors.pricingLocalCountries = "Specify at least one country or country group for local pricing.";
    }

    const intPrice = Number(form.pricingInternationalPrice);
    if (
      form.pricingInternationalPrice.trim() === "" ||
      !Number.isFinite(intPrice) ||
      intPrice < 0
    ) {
      errors.pricingInternationalPrice =
        "International price must be a valid non-negative number.";
    }
    if (
      !form.pricingInternationalCurrency.trim() ||
      !/^[A-Z]{3}$/.test(form.pricingInternationalCurrency.trim())
    ) {
      errors.pricingInternationalCurrency =
        "International currency must be a 3-letter code (e.g. USD).";
    }
    if (
      !form.pricingInternationalAllCountries &&
      !form.pricingInternationalCountries.trim()
    ) {
      errors.pricingInternationalCountries =
        "Specify at least one country or country group for international pricing.";
    }
  }

  form.contacts.forEach((contact, index) => {
    const hasContent =
      isNonEmpty(contact.name) ||
      isNonEmpty(contact.phone) ||
      isNonEmpty(contact.email);
    if (!hasContent) return;
    const messages: string[] = [];
    if (!isNonEmpty(contact.phone)) messages.push("Phone number is required.");
    if (
      isNonEmpty(contact.email) &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email?.trim() ?? "")
    ) {
      messages.push("Enter a valid email address.");
    }
    if (messages.length > 0) errors[`contacts.${index}`] = messages.join(" ");
  });

  return errors;
};

const formatTimestamp = (timestamp: Timestamp | null): string => {
  if (!timestamp) return "N/A";
  return timestamp.toDate().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

const formatTime = (time: string): string => {
  if (!time) return "N/A";
  const [hours, minutes] = time.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
};

const getStatusStyles = (status: EventStatus): string => {
  switch (status) {
    case "published":
      return "bg-emerald-100 text-emerald-700";
    case "completed":
      return "bg-blue-100 text-blue-700";
    case "cancelled":
      return "bg-red-100 text-red-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
};

function SectionHeading({
  step,
  title,
  description,
}: {
  step: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="flex items-start gap-3 border-b border-slate-200 pb-3">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0055b8] text-xs font-black text-white">
        {step}
      </span>
      <div>
        <h3 className="text-sm font-black text-slate-900">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
    </div>
  );
}

function StringListEditor({
  label,
  items,
  placeholder,
  onChange,
  onAdd,
  onRemove,
}: {
  label: string;
  items: string[];
  placeholder: string;
  onChange: (index: number, value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className={LABEL_CLASS}>{label}</span>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
        >
          <Plus size={14} />
          Add
        </button>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500">No items yet.</p>
      ) : (
        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                type="text"
                value={item}
                onChange={(event) => onChange(index, event.target.value)}
                placeholder={placeholder}
                className={INPUT_CLASS}
              />
              <button
                type="button"
                onClick={() => onRemove(index)}
                aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
                className="shrink-0 rounded-lg p-2 text-red-500 transition-colors hover:bg-red-50 hover:text-red-700"
              >
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminEventsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<Event[]>([]);
  const [fetchingEvents, setFetchingEvents] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImageId, setUploadingImageId] = useState<string | null>(null);
  const [uploadingVideoId, setUploadingVideoId] = useState<string | null>(null);
  const [formData, setFormData] = useState<EventFormState>(() => createEmptyForm());
  const [errors, setErrors] = useState<FormErrors>({});
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const fetchEvents = useCallback(async () => {
    setFetchingEvents(true);
    try {
      const snapshot = await getDocs(collection(db, "events"));
      const loaded = snapshot.docs.map((document) => documentToEvent(document));
      loaded.sort((a, b) => {
        const aTime = a.startDate?.toMillis() ?? Number.MAX_SAFE_INTEGER;
        const bTime = b.startDate?.toMillis() ?? Number.MAX_SAFE_INTEGER;
        return aTime - bTime;
      });
      setEvents(loaded);
    } catch (error) {
      console.error("Error fetching events:", error);
      setToast({ type: "error", message: "Failed to load events. Please try again." });
    } finally {
      setFetchingEvents(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (!currentUser) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      try {
        const userSnapshot = await getDoc(doc(db, "users", currentUser.uid));
        const admin = Boolean(userSnapshot.exists() && userSnapshot.data()?.role === "admin");
        setIsAdmin(admin);
        if (admin) await fetchEvents();
      } catch (error) {
        console.error("Error fetching admin profile:", error);
        setIsAdmin(false);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [fetchEvents]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const closeModal = () => {
    setShowModal(false);
    setEditingEvent(null);
    setFormData(createEmptyForm());
    setErrors({});
  };

  const handleCloseModal = () => {
    if (!saving && !uploadingImageId && !uploadingVideoId) closeModal();
  };

  const handleOpenModal = (event?: Event) => {
    setErrors({});
    setToast(null);
    if (event) {
      setEditingEvent(event);
      setFormData(eventToForm(event));
    } else {
      setEditingEvent(null);
      setFormData(createEmptyForm());
    }
    setShowModal(true);
  };

  const updateStringList = <K extends StringListKey>(key: K, index: number, value: string) => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      next[key] = next[key].map((item, itemIndex) => (itemIndex === index ? value : item));
      return next;
    });
  };

  const addStringListItem = <K extends StringListKey>(key: K) => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      next[key] = [...next[key], ""];
      return next;
    });
  };

  const removeStringListItem = <K extends StringListKey>(key: K, index: number) => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      next[key] = next[key].filter((_, itemIndex) => itemIndex !== index);
      return next;
    });
  };

  const updateRegistrationInclude = (index: number, value: string) => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      next.registration.includes = next.registration.includes.map((item, itemIndex) =>
        itemIndex === index ? value : item,
      );
      return next;
    });
  };

  const addRegistrationInclude = () => {
    setFormData((prev) => ({
      ...prev,
      registration: { ...prev.registration, includes: [...prev.registration.includes, ""] },
    }));
  };

  const removeRegistrationInclude = (index: number) => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      next.registration.includes = next.registration.includes.filter(
        (_, itemIndex) => itemIndex !== index,
      );
      return next;
    });
  };

  const updateContact = (index: number, field: keyof EventContact, value: string) => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      const contact = next.contacts[index];
      if (!contact) return prev;
      next.contacts[index] = { ...contact, [field]: value };
      return next;
    });
  };

  const addContact = () => {
    setFormData((prev) => ({
      ...prev,
      contacts: [...prev.contacts, { name: "", phone: "", email: "" }],
    }));
  };

  const removeContact = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((_, contactIndex) => contactIndex !== index),
    }));
  };

  const updateImage = <K extends keyof EventImage>(
    index: number,
    field: K,
    value: EventImage[K],
  ) => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      const image = next.images[index];
      if (!image) return prev;
      next.images[index] = { ...image, [field]: value };
      return next;
    });
  };

  const addImage = () => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      const maxOrder = prev.images.reduce((maximum, image) => Math.max(maximum, image.order), -1);
      next.images.push({
        id: createId(),
        url: "",
        caption: "",
        alt: "",
        order: maxOrder + 1,
      });
      return next;
    });
  };

  const removeImage = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images.filter((_, imageIndex) => imageIndex !== index),
    }));
  };

  const updateVideo = <K extends keyof EventVideo>(
    index: number,
    field: K,
    value: EventVideo[K],
  ) => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      const video = next.videos[index];
      if (!video) return prev;
      next.videos[index] = { ...video, [field]: value };
      return next;
    });
  };

  const addVideo = () => {
    setFormData((prev) => {
      const next: EventFormState = { ...prev };
      const maxOrder = prev.videos.reduce((maximum, video) => Math.max(maximum, video.order), -1);
      next.videos.push({
        id: createId(),
        title: "",
        url: "",
        provider: "other",
        order: maxOrder + 1,
      });
      return next;
    });
  };

  const removeVideo = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      videos: prev.videos.filter((_, videoIndex) => videoIndex !== index),
    }));
  };

  const uploadFileToCloudinary = async (file: File, folder: string): Promise<string | null> => {
    const uploadFormData = new FormData();
    uploadFormData.append("file", file);
    uploadFormData.append("folder", folder);
    try {
      const response = await fetch("/api/cloudinary-upload", {
        method: "POST",
        body: uploadFormData,
      });
      if (!response.ok) return null;
      const data = (await response.json()) as { secure_url?: string };
      return data.secure_url ?? null;
    } catch (error) {
      console.error("Error uploading image:", error);
      return null;
    }
  };

  const handleImageUpload = async (
    index: number,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const imageId = formData.images[index]?.id ?? null;
    setUploadingImageId(imageId);
    try {
      const url = await uploadFileToCloudinary(file, "fbm-events");
      if (!url) {
        setToast({ type: "error", message: "Failed to upload image. Please try again." });
        return;
      }
      setFormData((prev) => {
        const next: EventFormState = { ...prev };
        const image = next.images[index];
        if (!image) return prev;
        next.images[index] = { ...image, url };
        return next;
      });
    } finally {
      setUploadingImageId(null);
      event.target.value = "";
    }
  };

  const handleVideoUpload = async (
    index: number,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const videoId = formData.videos[index]?.id ?? null;
    setUploadingVideoId(videoId);
    try {
      const url = await uploadFileToCloudinary(file, "fbm-events");
      if (!url) {
        setToast({ type: "error", message: "Failed to upload video. Please try again." });
        return;
      }
      setFormData((prev) => {
        const next: EventFormState = { ...prev };
        const video = next.videos[index];
        if (!video) return prev;
        next.videos[index] = { ...video, url, source: "upload" };
        return next;
      });
    } finally {
      setUploadingVideoId(null);
      event.target.value = "";
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (uploadingImageId || uploadingVideoId) {
      setToast({ type: "error", message: "Please wait for the upload to finish before saving." });
      return;
    }

    const validationErrors = validateEventForm(formData);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setToast({ type: "error", message: "Please fix the highlighted fields and try again." });
      return;
    }

    setErrors({});
    setSaving(true);

    try {
      const eventData = buildEventData(formData, editingEvent);
      if (editingEvent) {
        await updateDoc(doc(db, "events", editingEvent.id), eventData);
      } else {
        await addDoc(collection(db, "events"), eventData);
      }
      await fetchEvents();
      closeModal();
      setToast({
        type: "success",
        message: editingEvent ? "Event updated successfully." : "Event created successfully.",
      });
    } catch (error) {
      console.error("Error saving event:", error);
      setToast({ type: "error", message: "Failed to save event. Please try again." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (event: Event) => {
    if (!confirm(`Are you sure you want to delete "${event.title}"? This action cannot be undone.`)) {
      return;
    }
    try {
      await deleteDoc(doc(db, "events", event.id));
      await fetchEvents();
      setToast({ type: "success", message: "Event deleted successfully." });
    } catch (error) {
      console.error("Error deleting event:", error);
      setToast({ type: "error", message: "Failed to delete event. Please try again." });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFDF9]">
        <div className="rounded-2xl bg-white px-8 py-6 shadow-lg">
          <p className="font-medium text-slate-600">Checking permissions...</p>
        </div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFDF9]">
        <div className="rounded-2xl bg-white px-8 py-6 shadow-lg">
          <p className="font-medium text-red-600">
            {!user
              ? "You must be signed in to access the admin section."
              : 'Access denied. Your account must be assigned role: "admin" in Firestore.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <AdminSidebar />

      <main className="ml-0 lg:ml-64 min-h-screen bg-[#F8FAFC] p-8 pt-20 lg:pt-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-4xl font-black text-slate-900">Events Management</h1>
            <p className="mt-2 text-slate-600">Create and manage church events</p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenModal()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
          >
            <Plus size={18} />
            Add Event
          </button>
        </div>

        <div className="rounded-3xl bg-white p-6 shadow-lg">
          {fetchingEvents ? (
            <div className="py-12 text-center text-slate-500">Loading events...</div>
          ) : events.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <CalendarIcon className="mx-auto mb-4 h-12 w-12 text-slate-300" />
              <p className="text-lg">No events yet</p>
              <p className="mt-2 text-sm">Click &quot;Add Event&quot; to create your first event</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="py-3 text-left text-sm font-bold text-slate-700">Event</th>
                    <th className="py-3 text-left text-sm font-bold text-slate-700">Date</th>
                    <th className="py-3 text-left text-sm font-bold text-slate-700">Location</th>
                    <th className="py-3 text-left text-sm font-bold text-slate-700">Status</th>
                    <th className="py-3 text-left text-sm font-bold text-slate-700">Featured</th>
                    <th className="py-3 text-left text-sm font-bold text-slate-700">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event) => (
                    <tr key={event.id} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-medium text-slate-900">{event.title}</p>
                            {event.category && (
                              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                                {event.category}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 max-w-md text-xs text-slate-500 line-clamp-2">
                            {event.description}
                          </p>
                        </div>
                      </td>
                      <td className="py-4 text-sm text-slate-600">
                        <p>{formatTimestamp(event.startDate)}</p>
                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                          <Clock size={12} />
                          {formatTime(event.time ?? "")}
                        </p>
                      </td>
                      <td className="py-4 text-sm text-slate-600">
                        <p className="flex max-w-xs items-center gap-1 truncate">
                          <MapPin size={14} className="shrink-0 text-slate-400" />
                          {event.location || "N/A"}
                        </p>
                      </td>
                      <td className="py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${getStatusStyles(
                            event.status,
                          )}`}
                        >
                          {event.status}
                        </span>
                      </td>
                      <td className="py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                            event.featured
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {event.featured ? "Yes" : "No"}
                        </span>
                      </td>
                      <td className="py-4">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenModal(event)}
                            className="rounded-lg bg-blue-50 p-2 text-blue-600 transition-colors hover:bg-blue-100"
                            title="Edit"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(event)}
                            className="rounded-lg bg-red-50 p-2 text-red-600 transition-colors hover:bg-red-100"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 sm:items-center"
          onClick={saving ? undefined : handleCloseModal}
        >
          <div
            className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-black text-slate-900">
                  {editingEvent ? "Edit Event" : "Add New Event"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {editingEvent
                    ? "Update the details of this event."
                    : "Create a new event with its full programme and media."}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={saving || Boolean(uploadingImageId)}
                className="rounded-full bg-slate-100 p-2 text-slate-600 transition-colors hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
                aria-label="Close event form"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-8" noValidate>
              {Object.keys(errors).length > 0 && (
                <div className="flex items-start gap-3 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                  <span>Please fix the highlighted fields before saving.</span>
                </div>
              )}

              <section className="space-y-4">
                <SectionHeading
                  step="A"
                  title="Basic Information"
                  description="The core details shown for this event."
                />
                <div>
                  <label className={LABEL_CLASS} htmlFor="event-title">
                    Event Title *
                  </label>
                  <input
                    id="event-title"
                    type="text"
                    value={formData.title}
                    onChange={(event) => setFormData((prev) => ({ ...prev, title: event.target.value }))}
                    className={`${INPUT_CLASS} ${errors.title ? ERROR_BORDER_CLASS : ""}`}
                    placeholder="Enter event title"
                  />
                  {errors.title && <p className={ERROR_CLASS}>{errors.title}</p>}
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="event-description">
                    Description *
                  </label>
                  <textarea
                    id="event-description"
                    rows={6}
                    value={formData.description}
                    onChange={(event) =>
                      setFormData((prev) => ({ ...prev, description: event.target.value }))
                    }
                    className={`${INPUT_CLASS} ${errors.description ? ERROR_BORDER_CLASS : ""}`}
                    placeholder="Enter event description"
                  />
                  {errors.description && <p className={ERROR_CLASS}>{errors.description}</p>}
                </div>
                <div>
                  <label className={LABEL_CLASS} htmlFor="event-category">
                    Category
                  </label>
                  <input
                    id="event-category"
                    type="text"
                    value={formData.category}
                    onChange={(event) => setFormData((prev) => ({ ...prev, category: event.target.value }))}
                    className={INPUT_CLASS}
                    placeholder="e.g. Church Conference"
                  />
                </div>
              </section>

              <section className="space-y-4">
                <SectionHeading
                  step="B"
                  title="Schedule and Venue"
                  description="Set the dates, time and location for the event."
                />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-start-date">
                      Start Date *
                    </label>
                    <input
                      id="event-start-date"
                      type="date"
                      value={formData.startDate}
                      onChange={(event) =>
                        setFormData((prev) => ({ ...prev, startDate: event.target.value }))
                      }
                      className={`${INPUT_CLASS} ${errors.startDate ? ERROR_BORDER_CLASS : ""}`}
                    />
                    {errors.startDate && <p className={ERROR_CLASS}>{errors.startDate}</p>}
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-end-date">
                      End Date
                    </label>
                    <input
                      id="event-end-date"
                      type="date"
                      value={formData.endDate}
                      onChange={(event) =>
                        setFormData((prev) => ({ ...prev, endDate: event.target.value }))
                      }
                      className={`${INPUT_CLASS} ${errors.endDate ? ERROR_BORDER_CLASS : ""}`}
                    />
                    {errors.endDate && <p className={ERROR_CLASS}>{errors.endDate}</p>}
                    <p className="mt-1 text-xs text-slate-500">
                      If left blank, the event ends on the start date.
                    </p>
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-arrival-date">
                      Arrival Date (optional)
                    </label>
                    <input
                      id="event-arrival-date"
                      type="date"
                      value={formData.arrivalDate}
                      onChange={(event) =>
                        setFormData((prev) => ({ ...prev, arrivalDate: event.target.value }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-time">
                      Time
                    </label>
                    <input
                      id="event-time"
                      type="time"
                      value={formData.time}
                      onChange={(event) => setFormData((prev) => ({ ...prev, time: event.target.value }))}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-timezone">
                      Timezone
                    </label>
                    <select
                      id="event-timezone"
                      value={formData.timezone}
                      onChange={(event) =>
                        setFormData((prev) => ({ ...prev, timezone: event.target.value }))
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="Africa/Nairobi">Africa/Nairobi (EAT)</option>
                      <option value="Africa/Accra">Africa/Accra (GMT)</option>
                      <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
                      <option value="Europe/London">Europe/London (GMT/BST)</option>
                      <option value="America/New_York">America/New_York (ET)</option>
                      <option value="UTC">UTC</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className={LABEL_CLASS} htmlFor="event-location">
                      Location *
                    </label>
                    <input
                      id="event-location"
                      type="text"
                      value={formData.location}
                      onChange={(event) =>
                        setFormData((prev) => ({ ...prev, location: event.target.value }))
                      }
                      className={`${INPUT_CLASS} ${errors.location ? ERROR_BORDER_CLASS : ""}`}
                      placeholder="Enter event location"
                    />
                    {errors.location && <p className={ERROR_CLASS}>{errors.location}</p>}
                  </div>
                  <div className="md:col-span-2">
                    <label className={LABEL_CLASS} htmlFor="event-address">
                      Full Address (optional)
                    </label>
                    <input
                      id="event-address"
                      type="text"
                      value={formData.address}
                      onChange={(event) => setFormData((prev) => ({ ...prev, address: event.target.value }))}
                      className={INPUT_CLASS}
                      placeholder="Enter the full venue address"
                    />
                  </div>
                </div>
              </section>

              <section className="space-y-4">
                <SectionHeading
                  step="C"
                  title="Theme"
                  description="Add a theme, scripture and reference for the event."
                />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-theme-title">
                      Theme Title
                    </label>
                    <input
                      id="event-theme-title"
                      type="text"
                      value={formData.theme.title}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          theme: { ...prev.theme, title: event.target.value },
                        }))
                      }
                      className={INPUT_CLASS}
                      placeholder="Theme title"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-theme-scripture">
                      Scripture Text
                    </label>
                    <input
                      id="event-theme-scripture"
                      type="text"
                      value={formData.theme.scripture ?? ""}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          theme: { ...prev.theme, scripture: event.target.value },
                        }))
                      }
                      className={INPUT_CLASS}
                      placeholder="Scripture text"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-theme-reference">
                      Scripture Reference
                    </label>
                    <input
                      id="event-theme-reference"
                      type="text"
                      value={formData.theme.reference ?? ""}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          theme: { ...prev.theme, reference: event.target.value },
                        }))
                      }
                      className={INPUT_CLASS}
                      placeholder="e.g. Isaiah 40:31"
                    />
                  </div>
                </div>
              </section>

              <section className="space-y-4">
                <SectionHeading
                  step="D"
                  title="Registration"
                  description="Set the fee, what is included and where people register."
                />
                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <span className="text-sm font-bold text-slate-700">Registration required</span>
                  <input
                    type="checkbox"
                    checked={formData.registrationEnabled}
                    onChange={(event) => setFormData((prev) => ({
                      ...prev,
                      registrationEnabled: event.target.checked,
                    }))}
                    className="h-5 w-5 rounded border-slate-300 text-[#0055b8] focus:ring-[#0055b8]"
                  />
                </label>
                {formData.registrationEnabled && <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-registration-fee">
                      Registration Fee *
                    </label>
                    <input
                      id="event-registration-fee"
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.registration.fee}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          registration: { ...prev.registration, fee: event.target.value },
                        }))
                      }
                      className={`${INPUT_CLASS} ${errors.fee ? ERROR_BORDER_CLASS : ""}`}
                    />
                    {errors.fee && <p className={ERROR_CLASS}>{errors.fee}</p>}
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-registration-currency">
                      Currency
                    </label>
                    <input
                      id="event-registration-currency"
                      type="text"
                      value={formData.registration.currency}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          registration: { ...prev.registration, currency: event.target.value },
                        }))
                      }
                      className={INPUT_CLASS}
                      placeholder="KES"
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-registration-deadline">
                      Registration Deadline (optional)
                    </label>
                    <input
                      id="event-registration-deadline"
                      type="date"
                      value={formData.registration.deadline}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          registration: { ...prev.registration, deadline: event.target.value },
                        }))
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
                <StringListEditor
                  label="What's Included"
                  items={formData.registration.includes}
                  placeholder="e.g. Venue access"
                  onChange={updateRegistrationInclude}
                  onAdd={addRegistrationInclude}
                  onRemove={removeRegistrationInclude}
                />
                <div>
                  <label className={LABEL_CLASS} htmlFor="event-registration-url">
                    Registration URL (optional)
                  </label>
                  <input
                    id="event-registration-url"
                    type="url"
                    value={formData.registration.registrationUrl}
                    onChange={(event) =>
                      setFormData((prev) => ({
                        ...prev,
                        registration: { ...prev.registration, registrationUrl: event.target.value },
                      }))
                    }
                    className={`${INPUT_CLASS} ${errors.registrationUrl ? ERROR_BORDER_CLASS : ""}`}
                    placeholder="https://example.com/register"
                  />
                  {errors.registrationUrl && (
                    <p className={ERROR_CLASS}>{errors.registrationUrl}</p>
                  )}
                </div>
                </>}
              </section>

              <section className="space-y-4">
                <SectionHeading
                  step="P"
                  title="Location-Based Pricing"
                  description="Configure different registration fees based on the participant's country of residence."
                />
                <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <span className="text-sm font-bold text-slate-700">Enable location-based pricing</span>
                  <input
                    type="checkbox"
                    checked={formData.pricingEnabled}
                    onChange={(event) =>
                      setFormData((prev) => ({ ...prev, pricingEnabled: event.target.checked }))
                    }
                    className="h-5 w-5 rounded border-slate-300 text-[#0055b8] focus:ring-[#0055b8]"
                  />
                </label>
                {formData.pricingEnabled && <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <label className={LABEL_CLASS} htmlFor="event-pricing-default-category">
                      Default pricing category
                    </label>
                    <select
                      id="event-pricing-default-category"
                      value={formData.pricingDefaultCategory}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          pricingDefaultCategory: event.target.value as "local" | "international",
                        }))
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="local">Local (default for Kenya)</option>
                      <option value="international">International (default for other countries)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className={LABEL_CLASS} htmlFor="event-pricing-local-countries">
                      Local countries / groups
                    </label>
                    <p className="text-xs text-slate-500">
                      Comma-separated ISO codes (e.g. KE) or group names (e.g. africa). Leave empty with "All countries" checked to cover everyone.
                    </p>
                    <input
                      id="event-pricing-local-countries"
                      type="text"
                      value={formData.pricingLocalCountries}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          pricingLocalCountries: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} ${errors.pricingLocalCountries ? ERROR_BORDER_CLASS : ""}`}
                      placeholder="KE"
                    />
                    {errors.pricingLocalCountries && (
                      <p className={ERROR_CLASS}>{errors.pricingLocalCountries}</p>
                    )}
                    <label className="flex items-start gap-2 mt-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={formData.pricingLocalAllCountries}
                        onChange={(event) =>
                          setFormData((prev) => ({
                            ...prev,
                            pricingLocalAllCountries: event.target.checked,
                          }))
                        }
                        className="h-5 w-5 rounded border-slate-300 text-[#0055b8] focus:ring-[#0055b8] mt-0.5 shrink-0"
                      />
                      <span className="text-sm text-slate-600">
                        Apply to all countries
                      </span>
                    </label>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-pricing-local-price">
                      Local price *
                    </label>
                    <input
                      id="event-pricing-local-price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.pricingLocalPrice}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          pricingLocalPrice: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} ${errors.pricingLocalPrice ? ERROR_BORDER_CLASS : ""}`}
                      placeholder="1000"
                    />
                    {errors.pricingLocalPrice && <p className={ERROR_CLASS}>{errors.pricingLocalPrice}</p>}
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-pricing-local-currency">
                      Local currency *
                    </label>
                    <input
                      id="event-pricing-local-currency"
                      type="text"
                      value={formData.pricingLocalCurrency}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          pricingLocalCurrency: event.target.value.toUpperCase(),
                        }))
                      }
                      className={`${INPUT_CLASS} ${errors.pricingLocalCurrency ? ERROR_BORDER_CLASS : ""}`}
                      placeholder="KES"
                    />
                    {errors.pricingLocalCurrency && <p className={ERROR_CLASS}>{errors.pricingLocalCurrency}</p>}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <label className={LABEL_CLASS} htmlFor="event-pricing-international-countries">
                      International countries / groups
                    </label>
                    <p className="text-xs text-slate-500">
                      Comma-separated ISO codes or group names. Leave empty with "All countries" checked.
                    </p>
                    <input
                      id="event-pricing-international-countries"
                      type="text"
                      value={formData.pricingInternationalCountries}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          pricingInternationalCountries: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} ${errors.pricingInternationalCountries ? ERROR_BORDER_CLASS : ""}`}
                      placeholder="ALL"
                    />
                    {errors.pricingInternationalCountries && (
                      <p className={ERROR_CLASS}>{errors.pricingInternationalCountries}</p>
                    )}
                    <label className="flex items-start gap-2 mt-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={formData.pricingInternationalAllCountries}
                        onChange={(event) =>
                          setFormData((prev) => ({
                            ...prev,
                            pricingInternationalAllCountries: event.target.checked,
                          }))
                        }
                        className="h-5 w-5 rounded border-slate-300 text-[#0055b8] focus:ring-[#0055b8] mt-0.5 shrink-0"
                      />
                      <span className="text-sm text-slate-600">
                        Apply to all countries
                      </span>
                    </label>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-pricing-international-price">
                      International price *
                    </label>
                    <input
                      id="event-pricing-international-price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.pricingInternationalPrice}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          pricingInternationalPrice: event.target.value,
                        }))
                      }
                      className={`${INPUT_CLASS} ${errors.pricingInternationalPrice ? ERROR_BORDER_CLASS : ""}`}
                      placeholder="500"
                    />
                    {errors.pricingInternationalPrice && <p className={ERROR_CLASS}>{errors.pricingInternationalPrice}</p>}
                  </div>
                  <div>
                    <label className={LABEL_CLASS} htmlFor="event-pricing-international-currency">
                      International currency *
                    </label>
                    <input
                      id="event-pricing-international-currency"
                      type="text"
                      value={formData.pricingInternationalCurrency}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          pricingInternationalCurrency: event.target.value.toUpperCase(),
                        }))
                      }
                      className={`${INPUT_CLASS} ${errors.pricingInternationalCurrency ? ERROR_BORDER_CLASS : ""}`}
                      placeholder="USD"
                    />
                    {errors.pricingInternationalCurrency && <p className={ERROR_CLASS}>{errors.pricingInternationalCurrency}</p>}
                  </div>
                </div>
                <div className="rounded-lg bg-blue-50 p-4 border border-blue-100">
                  <p className="text-sm text-blue-700">
                    When enabled, participants will see the fee for their country of residence.
                    The backend validates the amount server-side before creating a payment request.
                    Existing registrations keep their original price even if you change pricing later.
                  </p>
                </div>
                </>}
              </section>

              <section className="space-y-6">
                <SectionHeading
                  step="E"
                  title="Programme"
                  description="Add activities, competitions, speakers and what attendees should bring."
                />
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <StringListEditor
                    label="Activities"
                    items={formData.activities}
                    placeholder="e.g. Worship service"
                    onChange={(index, value) => updateStringList("activities", index, value)}
                    onAdd={() => addStringListItem("activities")}
                    onRemove={(index) => removeStringListItem("activities", index)}
                  />
                  <StringListEditor
                    label="Competitions"
                    items={formData.competitions}
                    placeholder="e.g. Poetry recital"
                    onChange={(index, value) => updateStringList("competitions", index, value)}
                    onAdd={() => addStringListItem("competitions")}
                    onRemove={(index) => removeStringListItem("competitions", index)}
                  />
                  <StringListEditor
                    label="Guest Speakers"
                    items={formData.speakers}
                    placeholder="e.g. Pastor John Doe"
                    onChange={(index, value) => updateStringList("speakers", index, value)}
                    onAdd={() => addStringListItem("speakers")}
                    onRemove={(index) => removeStringListItem("speakers", index)}
                  />
                  <StringListEditor
                    label="What Attendees Should Bring"
                    items={formData.whatToBring}
                    placeholder="e.g. Writing materials"
                    onChange={(index, value) => updateStringList("whatToBring", index, value)}
                    onAdd={() => addStringListItem("whatToBring")}
                    onRemove={(index) => removeStringListItem("whatToBring", index)}
                  />
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <SectionHeading
                    step="F"
                    title="Contact Information"
                    description="Add the contacts people can reach for more information."
                  />
                  <button
                    type="button"
                    onClick={addContact}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
                  >
                    <Plus size={14} />
                    Add Contact
                  </button>
                </div>
                {formData.contacts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                    No contacts added. Click &quot;Add Contact&quot; to include support details.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {formData.contacts.map((contact, index) => (
                      <div key={index} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="text-sm font-bold text-slate-900">Contact {index + 1}</p>
                          <button
                            type="button"
                            onClick={() => removeContact(index)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-red-600 transition-colors hover:bg-red-50"
                          >
                            <X size={14} /> Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                          <div>
                            <label
                              className={LABEL_CLASS}
                              htmlFor={`event-contact-name-${index}`}
                            >
                              Name (optional)
                            </label>
                            <input
                              id={`event-contact-name-${index}`}
                              type="text"
                              value={contact.name ?? ""}
                              onChange={(event) => updateContact(index, "name", event.target.value)}
                              className={INPUT_CLASS}
                              placeholder="Contact name"
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS} htmlFor={`event-contact-phone-${index}`}>
                              Phone *
                            </label>
                            <input
                              id={`event-contact-phone-${index}`}
                              type="tel"
                              value={contact.phone}
                              onChange={(event) => updateContact(index, "phone", event.target.value)}
                              className={`${INPUT_CLASS} ${
                                errors[`contacts.${index}`] ? ERROR_BORDER_CLASS : ""
                              }`}
                              placeholder="Contact phone"
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS} htmlFor={`event-contact-email-${index}`}>
                              Email (optional)
                            </label>
                            <input
                              id={`event-contact-email-${index}`}
                              type="email"
                              value={contact.email ?? ""}
                              onChange={(event) => updateContact(index, "email", event.target.value)}
                              className={`${INPUT_CLASS} ${
                                errors[`contacts.${index}`] ? ERROR_BORDER_CLASS : ""
                              }`}
                              placeholder="Contact email"
                            />
                          </div>
                        </div>
                        {errors[`contacts.${index}`] && (
                          <p className={ERROR_CLASS}>{errors[`contacts.${index}`]}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <SectionHeading
                    step="G"
                    title="Event Images"
                    description="Add multiple images with captions, alt text and display order."
                  />
                  <button
                    type="button"
                    onClick={addImage}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
                  >
                    <Plus size={14} />
                    Add Image
                  </button>
                </div>
                {formData.images.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    <ImageIcon className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    No images added yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {formData.images.map((image, index) => (
                      <div key={image.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900">Image {index + 1}</p>
                          <div className="flex items-center gap-3">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
                              Order
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={image.order}
                                onChange={(event) =>
                                  updateImage(index, "order", Number(event.target.value) || 0)
                                }
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-[#0055b8] focus:outline-none"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => removeImage(index)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-red-600 transition-colors hover:bg-red-50"
                            >
                              <X size={14} /> Remove
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div>
                            <label
                              className={LABEL_CLASS}
                              htmlFor={`event-image-url-${index}`}
                            >
                              Image URL *
                            </label>
                            <input
                              id={`event-image-url-${index}`}
                              type="url"
                              value={image.url}
                              onChange={(event) => updateImage(index, "url", event.target.value)}
                              className={`${INPUT_CLASS} ${
                                errors[`images.${index}`] ? ERROR_BORDER_CLASS : ""
                              }`}
                              placeholder="https://example.com/image.jpg"
                            />
                            {errors[`images.${index}`] && (
                              <p className={ERROR_CLASS}>{errors[`images.${index}`]}</p>
                            )}
                            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50">
                              <ImageIcon size={14} />
                              {uploadingImageId === image.id ? "Uploading..." : "Upload from computer"}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(event) => handleImageUpload(index, event)}
                                disabled={saving || uploadingImageId === image.id}
                              />
                            </label>
                          </div>
                          <div>
                            <label
                              className={LABEL_CLASS}
                              htmlFor={`event-image-caption-${index}`}
                            >
                              Caption
                            </label>
                            <input
                              id={`event-image-caption-${index}`}
                              type="text"
                              value={image.caption ?? ""}
                              onChange={(event) => updateImage(index, "caption", event.target.value)}
                              className={INPUT_CLASS}
                              placeholder="Caption"
                            />
                            <label
                              className={`${LABEL_CLASS} mt-3`}
                              htmlFor={`event-image-alt-${index}`}
                            >
                              Alt Text
                            </label>
                            <input
                              id={`event-image-alt-${index}`}
                              type="text"
                              value={image.alt ?? ""}
                              onChange={(event) => updateImage(index, "alt", event.target.value)}
                              className={INPUT_CLASS}
                              placeholder="Describe the image"
                            />
                          </div>
                        </div>
                        {image.url && (
                          <div className="mt-3">
                            <p className="mb-1 text-xs font-medium text-slate-500">Preview</p>
                            <img
                              src={image.url}
                              alt={image.alt || image.caption || `Event image ${index + 1}`}
                              className="h-32 w-full rounded-lg object-cover"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <SectionHeading
                    step="H"
                    title="Event Videos"
                    description="Add video links and metadata. Video files are not uploaded."
                  />
                  <button
                    type="button"
                    onClick={addVideo}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-200"
                  >
                    <Plus size={14} />
                    Add Video
                  </button>
                </div>
                {formData.videos.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    <Video className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                    No videos added yet.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {formData.videos.map((video, index) => (
                      <div key={video.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-bold text-slate-900">Video {index + 1}</p>
                          <div className="flex items-center gap-3">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
                              Order
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={video.order}
                                onChange={(event) =>
                                  updateVideo(index, "order", Number(event.target.value) || 0)
                                }
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-900 focus:border-[#0055b8] focus:outline-none"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => removeVideo(index)}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-red-600 transition-colors hover:bg-red-50"
                            >
                              <X size={14} /> Remove
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <div>
                            <label className={LABEL_CLASS} htmlFor={`event-video-title-${index}`}>
                              Title
                            </label>
                            <input
                              id={`event-video-title-${index}`}
                              type="text"
                              value={video.title}
                              onChange={(event) => updateVideo(index, "title", event.target.value)}
                              className={INPUT_CLASS}
                              placeholder="Video title"
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS} htmlFor={`event-video-url-${index}`}>
                              Video URL *
                            </label>
                            <input
                              id={`event-video-url-${index}`}
                              type="url"
                              value={video.url}
                              onChange={(event) => updateVideo(index, "url", event.target.value)}
                              className={`${INPUT_CLASS} ${
                                errors[`videos.${index}`] ? ERROR_BORDER_CLASS : ""
                              }`}
                              placeholder="https://youtu.be/..."
                            />
                            {errors[`videos.${index}`] && (
                              <p className={ERROR_CLASS}>{errors[`videos.${index}`]}</p>
                            )}
                            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50">
                              <Video size={14} />
                              {uploadingVideoId === video.id ? "Uploading..." : "Upload video file"}
                              <input
                                type="file"
                                accept="video/mp4,video/webm,video/ogg,video/quicktime"
                                className="hidden"
                                onChange={(event) => handleVideoUpload(index, event)}
                                disabled={saving || uploadingVideoId === video.id}
                              />
                            </label>
                          </div>
                          <div>
                            <label
                              className={LABEL_CLASS}
                              htmlFor={`event-video-thumbnail-${index}`}
                            >
                              Thumbnail URL (optional)
                            </label>
                            <input
                              id={`event-video-thumbnail-${index}`}
                              type="url"
                              value={video.thumbnail ?? ""}
                              onChange={(event) =>
                                updateVideo(index, "thumbnail", event.target.value)
                              }
                              className={INPUT_CLASS}
                              placeholder="https://example.com/thumbnail.jpg"
                            />
                          </div>
                          <div>
                            <label className={LABEL_CLASS} htmlFor={`event-video-provider-${index}`}>
                              Provider
                            </label>
                            <select
                              id={`event-video-provider-${index}`}
                              value={video.provider}
                              onChange={(event) =>
                                updateVideo(
                                  index,
                                  "provider",
                                  event.target.value as EventVideo["provider"],
                                )
                              }
                              className={INPUT_CLASS}
                            >
                              <option value="youtube">YouTube</option>
                              <option value="vimeo">Vimeo</option>
                              <option value="other">Other</option>
                            </select>
                          </div>
                        </div>
                        {video.thumbnail && (
                          <div className="mt-3">
                            <p className="mb-1 text-xs font-medium text-slate-500">
                              Thumbnail Preview
                            </p>
                            <img
                              src={video.thumbnail}
                              alt={video.title || `Event video ${index + 1}`}
                              className="h-32 w-full rounded-lg object-cover"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-4">
                <SectionHeading
                  step="I"
                  title="Publishing Settings"
                  description="Control how this event is featured and published."
                />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <span className="text-sm font-bold text-slate-700">Featured Event</span>
                    <input
                      type="checkbox"
                      checked={formData.featured}
                      onChange={(event) =>
                        setFormData((prev) => ({ ...prev, featured: event.target.checked }))
                      }
                      className="h-5 w-5 rounded border-slate-300 text-[#0055b8] focus:ring-[#0055b8]"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <span className="text-sm font-bold text-slate-700">Published</span>
                    <input
                      type="checkbox"
                      checked={formData.published}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          published: event.target.checked,
                          status: event.target.checked ? "published" : "draft",
                        }))
                      }
                      className="h-5 w-5 rounded border-slate-300 text-[#0055b8] focus:ring-[#0055b8]"
                    />
                  </label>
                  <div className="md:col-span-2">
                    <label className={LABEL_CLASS} htmlFor="event-status">
                      Status
                    </label>
                    <select
                      id="event-status"
                      value={formData.status}
                      onChange={(event) =>
                        setFormData((prev) => ({
                          ...prev,
                          status: event.target.value as EventStatus,
                          published: event.target.value !== "draft",
                        }))
                      }
                      className={INPUT_CLASS}
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                </div>
              </section>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-6 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={saving || Boolean(uploadingImageId)}
                  className={BUTTON_SECONDARY_CLASS}
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving || Boolean(uploadingImageId)} className={BUTTON_PRIMARY_CLASS}>
                  {uploadingImageId ? "Uploading image..." : saving ? "Saving..." : editingEvent ? "Update Event" : "Create Event"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed right-6 top-6 z-[100] flex max-w-md items-start gap-3 rounded-2xl px-5 py-4 text-sm font-bold text-white shadow-2xl ${
            toast.type === "success" ? "bg-emerald-600" : "bg-red-600"
          }`}
          role="status"
          aria-live="polite"
        >
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-white/80 transition-colors hover:text-white"
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}