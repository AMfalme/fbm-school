import { NextResponse } from "next/server";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/app/lib/firebase";
import {
  eventFromData,
  isPromotableEvent,
  type Event,
} from "@/app/lib/events";
import { detectCountry } from "@/app/lib/geo";
import { resolveEventPricing } from "@/app/lib/pricing";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const snapshot = await getDocs(collection(db, "events"));
    const events: Event[] = snapshot.docs.map((document) =>
      eventFromData(document.data(), document.id),
    );

    const now = new Date();
    const promotable = events
      .filter((event) => isPromotableEvent(event, now))
      .sort(
        (a, b) =>
          (a.startDate?.toMillis() ?? Number.MAX_SAFE_INTEGER) -
          (b.startDate?.toMillis() ?? Number.MAX_SAFE_INTEGER),
      );

    const event = promotable[0];
    if (!event) {
      return NextResponse.json({ event: null, country: null, countryName: null, pricing: null });
    }

    const country = await detectCountry(request);
    const pricing = resolveEventPricing({ registration: event.registration }, country);

    return NextResponse.json({
      event,
      country,
      countryName: pricing.countryName,
      pricing: {
        ok: pricing.ok,
        category: pricing.category,
        amount: pricing.amount,
        currency: pricing.currency,
        error: pricing.error,
      },
    });
  } catch (error) {
    console.error("Error fetching promo event:", error);
    return NextResponse.json(
      { error: "Failed to load upcoming events.", event: null },
      { status: 500 },
    );
  }
}
