import { Timestamp } from "firebase/firestore";
import type { EventPricing } from "./pricing";

export interface EventImage {
  id: string;
  url: string;
  caption?: string;
  alt?: string;
  order: number;
}

export interface EventVideo {
  id: string;
  title: string;
  url: string;
  thumbnail?: string;
  provider: "youtube" | "vimeo" | "other";
  source?: "upload" | "link";
  order: number;
}

export interface EventContact {
  name?: string;
  phone: string;
  email?: string;
}

export interface EventTheme {
  title: string;
  scripture?: string;
  reference?: string;
}

export interface EventRegistration {
  fee: number;
  currency: string;
  includes: string[];
  registrationUrl?: string;
  deadline?: Timestamp | null;
  pricing?: EventPricing;
}

export interface Event {
  id: string;

  title: string;
  description: string;
  category: string;

  startDate: Timestamp | null;
  endDate: Timestamp | null;
  arrivalDate?: Timestamp | null;
  time?: string;
  timezone: string;

  location: string;
  address?: string;

  theme?: EventTheme;
  registration?: EventRegistration;

  activities: string[];
  competitions: string[];
  speakers: string[];
  whatToBring: string[];

  contacts: EventContact[];

  images: EventImage[];
  videos: EventVideo[];

  featured: boolean;
  published: boolean;
  status: "draft" | "published" | "completed" | "cancelled";

  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type EventStatus = Event["status"];
export type { EventPricing, PricingResolutionCategory } from "./pricing";

const DEFAULT_EVENT_TIMEZONE = "Africa/Nairobi";
const DEFAULT_EVENT_CURRENCY = "KES";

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
    source:
      typeof video.source === "string" &&
      (video.source === "upload" || video.source === "link")
        ? video.source
        : undefined,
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
        : DEFAULT_EVENT_CURRENCY,
    includes: normalizeStringArray(registration.includes),
    ...(typeof registration.registrationUrl === "string" && registration.registrationUrl
      ? { registrationUrl: registration.registrationUrl }
      : {}),
    ...(deadline ? { deadline } : {}),
    ...(registration.pricing && typeof registration.pricing === "object"
      ? { pricing: registration.pricing }
      : {}),
  };
};

const isEventStatus = (value: unknown): value is EventStatus =>
  value === "draft" || value === "published" || value === "completed" || value === "cancelled";

export const eventFromData = (data: unknown, id: string): Event => {
  const record = (data ?? {}) as Record<string, unknown>;
  const legacyDate = toTimestampOrNull(record.date);
  const startDate = toTimestampOrNull(record.startDate) ?? legacyDate;
  const endDate = toTimestampOrNull(record.endDate) ?? startDate;
  const arrivalDate = toTimestampOrNull(record.arrivalDate);
  const legacyImage = typeof record.image === "string" ? record.image : "";
  const rawImages = Array.isArray(record.images) ? record.images : null;
  const images =
    rawImages && rawImages.length > 0
      ? rawImages.map((image, index) =>
          normalizeImage(image, index, `${id}-image-${index}`),
        )
      : legacyImage
        ? [{ id: `${id}-image`, url: legacyImage, caption: "", alt: "", order: 0 }]
        : [];
  const videos = Array.isArray(record.videos)
    ? record.videos.map((video, index) =>
        normalizeVideo(video, index, `${id}-video-${index}`),
      )
    : [];
  const contacts = Array.isArray(record.contacts)
    ? record.contacts.map((contact) => normalizeContact(contact))
    : [];
  const status = isEventStatus(record.status)
    ? record.status
    : record.published === false
      ? "draft"
      : "published";
  const published =
    typeof record.published === "boolean" ? record.published : status === "published";

  return {
    id,
    title: typeof record.title === "string" ? record.title : "",
    description: typeof record.description === "string" ? record.description : "",
    category: typeof record.category === "string" ? record.category : "",
    startDate,
    endDate,
    arrivalDate,
    time: typeof record.time === "string" ? record.time : "",
    timezone:
      typeof record.timezone === "string" && record.timezone
        ? record.timezone
        : DEFAULT_EVENT_TIMEZONE,
    location: typeof record.location === "string" ? record.location : "",
    address: typeof record.address === "string" ? record.address : undefined,
    theme: normalizeTheme(record.theme),
    registration: normalizeRegistration(record.registration),
    activities: normalizeStringArray(record.activities),
    competitions: normalizeStringArray(record.competitions),
    speakers: normalizeStringArray(record.speakers),
    whatToBring: normalizeStringArray(record.whatToBring),
    contacts,
    images,
    videos,
    featured: record.featured === true,
    published,
    status,
    createdAt: toTimestampOrNull(record.createdAt),
    updatedAt: toTimestampOrNull(record.updatedAt),
  };
};

export const isPubliclyVisible = (event: Event): boolean =>
  event.published &&
  (event.status === "published" ||
    event.status === "completed" ||
    event.status === "cancelled");

export const isRegistrationOpen = (event: Event, now: Date = new Date()): boolean => {
  const registration = event.registration;
  if (!registration) return true;
  if (event.status === "cancelled" || event.status === "completed") return false;
  if (!registration.deadline) return true;
  return registration.deadline.toMillis() > now.getTime();
};

export const isPromotableEvent = (event: Event, now: Date = new Date()): boolean => {
  if (!isPubliclyVisible(event)) return false;
  if (event.status !== "published") return false;
  if (!event.startDate) return false;
  if (event.startDate.toMillis() <= now.getTime()) return false;
  if (event.endDate && event.endDate.toMillis() <= now.getTime()) return false;
  return isRegistrationOpen(event, now);
};