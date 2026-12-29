import { NextResponse } from "next/server";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/app/lib/firebase";
import {
  eventFromData,
  isPromotableEvent,
  isRegistrationOpen,
} from "@/app/lib/events";
import { detectCountry } from "@/app/lib/geo";
import { resolveEventPricing } from "@/app/lib/pricing";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Event id is required" }, { status: 400 });
    }

    const snapshot = await getDoc(doc(db, "events", id));
    if (!snapshot.exists()) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const event = eventFromData(snapshot.data(), snapshot.id);

    if (!isPromotableEvent(event)) {
      return NextResponse.json(
        { error: "Registration is not open for this event.", registrationOpen: false },
        { status: 403 },
      );
    }

    const countryQuery = new URL(request.url).searchParams.get("country");
    const country =
      countryQuery && countryQuery !== "auto"
        ? countryQuery
        : await detectCountry(request);

    const pricing = resolveEventPricing({ registration: event.registration }, country);

    return NextResponse.json({
      event: {
        id: event.id,
        title: event.title,
        category: event.category,
        startDate: event.startDate,
        endDate: event.endDate,
        time: event.time,
        timezone: event.timezone,
        location: event.location,
        address: event.address,
        description: event.description,
        theme: event.theme,
      },
      country,
      countryName: pricing.countryName,
      registrationOpen: isRegistrationOpen(event),
      pricing: {
        ok: pricing.ok,
        category: pricing.category,
        amount: pricing.amount,
        currency: pricing.currency,
        pricingEnabled: pricing.pricingEnabled,
        country: pricing.country,
        countryScope: pricing.countryScope,
        error: pricing.error,
      },
    });
  } catch (error) {
    console.error("Error resolving event pricing:", error);
    return NextResponse.json(
      { error: "Failed to resolve registration pricing." },
      { status: 500 },
    );
  }
}
