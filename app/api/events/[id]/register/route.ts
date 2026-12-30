import { NextResponse } from "next/server";
import { doc, getDoc, setDoc, serverTimestamp, collection } from "firebase/firestore";
import { db } from "@/app/lib/firebase";
import { eventFromData, isPromotableEvent } from "@/app/lib/events";
import { detectCountry } from "@/app/lib/geo";
import { resolveEventPricing } from "@/app/lib/pricing";
import { sendEventRegistrationEmail } from "@/app/lib/email";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Event id is required" }, { status: 400 });
    }

    const body = await request.json();
    const {
      name,
      email,
      phone,
      country,
      countrySource,
      acceptTerms,
    } = body as {
      name?: string;
      email?: string;
      phone?: string;
      country?: string | null;
      countrySource?: string | null;
      acceptTerms?: unknown;
    };

    if (!name || !name.trim()) {
      return NextResponse.json({ error: "Full name is required." }, { status: 400 });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
    }
    if (acceptTerms !== true) {
      return NextResponse.json({ error: "You must accept the registration terms." }, { status: 400 });
    }

    const snapshot = await getDoc(doc(db, "events", id));
    if (!snapshot.exists()) {
      return NextResponse.json({ error: "Event not found." }, { status: 404 });
    }

    const event = eventFromData(snapshot.data(), snapshot.id);

    if (!isPromotableEvent(event)) {
      return NextResponse.json(
        { error: "Registration is not open for this event." },
        { status: 403 },
      );
    }

    const detectedCountry = await detectCountry(request);
    const resolvedCountry =
      country && country !== "auto" ? country : detectedCountry;
    const source = countrySource === "ip" ? "ip" : resolvedCountry ? "confirmed" : "ip";
    const finalCountry = resolvedCountry ?? detectedCountry ?? null;

    const pricing = resolveEventPricing({ registration: event.registration }, finalCountry);
    if (!pricing.ok) {
      return NextResponse.json(
        {
          error: pricing.error || "Registration pricing is not available for your country.",
          country: pricing.country,
          countryName: pricing.countryName,
        },
        { status: 400 },
      );
    }

    const registrationId = doc(collection(db, "registrations")).id;

    const registrationDoc = {
      eventId: event.id,
      eventTitle: event.title,
      eventCategory: event.category,
      eventStartDate: event.startDate ? event.startDate.toDate() : null,
      eventLocation: event.location,
      eventAddress: event.address,
      participantName: name.trim(),
      participantEmail: email.trim(),
      participantPhone: phone?.trim() ?? "",
      country: finalCountry,
      countryName: pricing.countryName,
      countrySource: source,
      detectedCountry: detectedCountry ?? null,
      amount: pricing.amount,
      currency: pricing.currency,
      pricingCategory: pricing.category,
      status: "registered",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, "registrations", registrationId), registrationDoc);

    // Send confirmation email (non-blocking on failure)
    sendEventRegistrationEmail({
      participantName: name.trim(),
      participantEmail: email.trim(),
      eventTitle: event.title,
      country: finalCountry ?? "",
      countryName: pricing.countryName,
      amount: pricing.amount,
      currency: pricing.currency,
    }).catch((err) => {
      console.error("Email delivery failed for registration", registrationId, err);
    });

    return NextResponse.json({
      ok: true,
      registrationId,
      amount: pricing.amount,
      currency: pricing.currency,
      category: pricing.category,
      country: pricing.country,
      countryName: pricing.countryName,
      eventTitle: event.title,
    });
  } catch (error) {
    console.error("Error creating event registration:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create registration." },
      { status: 500 },
    );
  }
}
