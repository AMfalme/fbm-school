import type { Timestamp } from "firebase/firestore";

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