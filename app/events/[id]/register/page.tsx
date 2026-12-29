"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronLeft,
  ExternalLink,
} from "lucide-react";
import Navbar from "../../../components/Navbar";
import Footer from "../../../components/Footer";
import { COUNTRIES } from "../../../lib/countries";
import { formatPrice, formatShortPrice } from "../../../lib/pricing";

type Step = "details" | "payment" | "success" | "error";

const ERROR_CLASS = "mt-1 text-xs font-medium text-red-600";

export default function EventRegistrationPage() {
  const params = useParams<{ id: string }>();
  const { id } = params;
  const searchParams = useSearchParams();
  const returnReference = searchParams.get("reference");

  const hasReturnReference = typeof window !== "undefined" && Boolean(returnReference);

  const [step, setStep] = useState<Step>(hasReturnReference ? "success" : "details");
  const [returning, setReturning] = useState(hasReturnReference);
  const [submittedReference, setSubmittedReference] = useState<string | null>(
    hasReturnReference ? returnReference : null,
  );
  const [paymentError, setPaymentError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);

  const [suggestedCountry] = useState<string | null>(null);
  const [countryLoading, setCountryLoading] = useState(false);
  const [pricing, setPricing] = useState<{
    ok: boolean;
    category: string;
    amount: number;
    currency: string;
    pricingEnabled: boolean;
    country: string | null;
    countryName: string | null;
    error?: string;
  } | null>(null);
  const suggestedCountryName = pricing?.countryName ?? null;
  const [registrationOpen, setRegistrationOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [paymentData, setPaymentData] = useState<{
    amount: number;
    currency: string;
    category: string;
    country: string | null;
    countryName: string | null;
    registrationId: string | null;
    authorizationUrl: string | null;
  } | null>(null);

  const eventId = id;

  const fetchQuote = useCallback(async (countryCode: string | null) => {
    setPricing((prev) => (prev ? { ...prev, error: undefined } : null));
    try {
      const url = countryCode
        ? `/api/events/${eventId}/pricing?country=${encodeURIComponent(countryCode)}`
        : `/api/events/${eventId}/pricing?country=auto`;
      const response = await fetch(url, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        setPricing(null);
        return;
      }
      setPricing({
        ok: data.pricing?.ok ?? false,
        category: data.pricing?.category ?? "standard",
        amount: Number(data.pricing?.amount) || 0,
        currency: data.pricing?.currency ?? "KES",
        pricingEnabled: data.pricing?.pricingEnabled ?? false,
        country: data.country ?? null,
        countryName: data.countryName ?? null,
        error: data.pricing?.error,
      });
      setRegistrationOpen(Boolean(data.registrationOpen));
    } catch (error) {
      console.error("Error fetching pricing:", error);
      setPricing(null);
    }
  }, [eventId]);

  const loadInitial = useCallback(async () => {
    if (!eventId) return;
    setCountryLoading(true);
    try {
      await fetchQuote("auto");
    } finally {
      setCountryLoading(false);
    }
  }, [eventId, fetchQuote]);

  useEffect(() => {
    void loadInitial();
  }, [eventId, loadInitial]);

  const handleCountryChange = (value: string) => {
    setCountry(value);
    void fetchQuote(value);
  };

  const useSuggestedCountry = () => {
    if (!suggestedCountry) return;
    setCountry(suggestedCountry);
    void fetchQuote(suggestedCountry);
  };

  const priceDisplay = useMemo(() => {
    if (!pricing) return null;
    if (!pricing.ok) {
      return {
        label: "Price unavailable",
        note: pricing.error || "Please contact us to register.",
        amount: 0,
        currency: pricing.currency,
      };
    }
    return {
      label: formatPrice(pricing.amount, pricing.currency),
      note: pricing.countryName
        ? `Price for ${pricing.countryName} (${pricing.category})`
        : `Price (${pricing.category})`,
      amount: pricing.amount,
      currency: pricing.currency,
    };
  }, [pricing]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setPaymentError(null);

    const resolvedCountry = country || suggestedCountry || null;
    if (!name.trim()) {
      setPaymentError("Full name is required.");
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setPaymentError("A valid email address is required.");
      return;
    }
    if (!resolvedCountry) {
      setPaymentError("Please select your country of residence.");
      return;
    }
    if (!acceptTerms) {
      setPaymentError("Please accept the registration terms.");
      return;
    }
    if (!pricing?.ok) {
      setPaymentError(
        "Registration pricing is not available for your country. Please contact us.",
      );
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/events/${eventId}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          country: resolvedCountry,
          countrySource: suggestedCountry && resolvedCountry === suggestedCountry ? "ip" : "confirmed",
          acceptTerms: true,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Failed to create registration. Please try again.");
      }

      setPaymentData({
        amount: data.amount,
        currency: data.currency,
        category: data.category,
        country: data.country,
        countryName: data.countryName,
        registrationId: data.registrationId,
        authorizationUrl: data.authorizationUrl,
      });
      setStep("payment");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create registration. Please try again.";
      setPaymentError(message);
    } finally {
      setSaving(false);
    }
  };

  const openPayment = () => {
    if (!paymentData?.authorizationUrl) return;
    window.location.href = paymentData.authorizationUrl;
  };

  useEffect(() => {
    if (!returnReference || !returning) return;
    (async () => {
      try {
        const response = await fetch(
          `/api/paystack/verify/${encodeURIComponent(returnReference)}`,
          { cache: "no-store" },
        );
        const data = await response.json();
        if (!response.ok || data.status !== "success") {
          setStep("error");
          setPaymentError(
            "Payment could not be verified. Please contact us if you were charged.",
          );
          return;
        }
        setSubmittedReference(returnReference);
        setPaymentData((prev) => ({
          ...(prev ?? ({} as { amount: number; currency: string; category: string; country: string | null; countryName: string | null; registrationId: string | null; authorizationUrl: string | null })),
          amount: Number(data.amount) || 0,
          currency: data.currency || "KES",
          category: (prev?.category ?? "") as string,
        }));
        setStep("success");
      } catch (error) {
        console.error("Error verifying payment:", error);
        setStep("error");
        setPaymentError(
          "Payment verification failed. Please contact us if you were charged.",
        );
      } finally {
        setReturning(false);
      }
    })();
  }, [returnReference, returning]);

  if (!eventId) {
    return (
      <div className="min-h-screen bg-[#FFFDF9]">
        <Navbar />
        <main className="mx-auto flex max-w-3xl flex-col items-center px-4 py-24 text-center sm:px-6 lg:px-8">
          <h1 className="text-3xl font-black text-slate-900 sm:text-4xl">
            Event not found
          </h1>
          <p className="mt-4 max-w-md text-slate-600">
            The event you tried to register for could not be found.
          </p>
          <Link
            href="/events"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
          >
            Browse all events
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  if (step === "success") {
    return (
      <div className="min-h-screen bg-[#FFFDF9]">
        <Navbar />
        <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex max-w-[560px] flex-col items-center justify-center rounded-3xl bg-emerald-50 p-8 text-center ring-1 ring-emerald-100 shadow-sm mx-auto">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 mb-4">
              <Check size={32} />
            </span>
            <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Registration confirmed
            </h2>
            <p className="mt-4 text-slate-600">
              Thank you for registering. Your payment has been verified and your
              spot is reserved.
            </p>
            {paymentData && (
              <div className="mt-6 rounded-xl bg-white p-5 ring-1 ring-slate-100 text-left">
                <p className="text-sm font-medium text-slate-500">Reference</p>
                <p className="mt-1 text-sm font-bold text-slate-900 break-all">
                  {submittedReference}
                </p>
                <p className="mt-3 text-sm font-medium text-slate-500">Amount</p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {formatPrice(paymentData.amount, paymentData.currency)}
                </p>
              </div>
            )}
            <Link
              href="/events"
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
            >
              Browse all events
              <ArrowRight size={16} />
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (step === "error") {
    return (
      <div className="min-h-screen bg-[#FFFDF9]">
        <Navbar />
        <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-red-50 p-8 text-center ring-1 ring-red-100 shadow-sm mx-auto max-w-[560px]">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-600 mb-4">
              <AlertTriangle size={32} />
            </span>
            <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Payment not completed
            </h2>
            <p className="mt-4 text-slate-600">{paymentError}</p>
            <button
              type="button"
              onClick={() => setStep("details")}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
            >
              <ChevronLeft size={16} />
              Try again
            </button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (!registrationOpen) {
    return (
      <div className="min-h-screen bg-[#FFFDF9]">
        <Navbar />
        <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-amber-50 p-8 text-center ring-1 ring-amber-100 shadow-sm mx-auto max-w-[560px]">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-600 mb-4">
              <Check size={32} />
            </span>
            <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
              Registration is closed
            </h2>
            <p className="mt-4 text-slate-600">
              Registrations for this event are no longer being accepted.
            </p>
            <Link
              href="/events"
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#0055b8] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#003d7a]"
            >
              Browse all events
              <ArrowRight size={16} />
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const countryOptions = COUNTRIES.map((c: { code: string; name: string }) => (
    <option key={c.code} value={c.code}>
      {c.name} ({c.code})
    </option>
  ));

  return (
    <div className="min-h-screen bg-[#FFFDF9]">
      <Navbar />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href={`/events/${eventId}`}
          className="inline-flex items-center gap-2 text-sm font-bold text-[#0055b8] hover:underline mb-6"
        >
          <ChevronLeft size={16} />
          Back to event
        </Link>

        <article className="rounded-3xl bg-white p-6 shadow-lg ring-1 ring-slate-100 sm:p-10">
          <header className="mb-6">
            <h1 className="text-3xl font-black text-slate-900 sm:text-4xl">
              Register for this event
            </h1>
            <p className="mt-2 text-slate-600">
              Complete the form below to reserve your place. The fee shown is
              calculated from your country of residence and is confirmed before
              payment.
            </p>
          </header>

          <form onSubmit={handleSubmit} className="space-y-6">
            <section className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-700">
                  Full name <span className="text-red-600">*</span>
                </label>
                <input
                  id="participant-name"
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-slate-900 focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 disabled:opacity-60"
                  placeholder="John Doe"
                  disabled={saving}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-700">
                  Email address <span className="text-red-600">*</span>
                </label>
                <input
                  id="participant-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-slate-900 focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 disabled:opacity-60"
                  placeholder="you@example.com"
                  disabled={saving}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-700">Phone number</label>
                <input
                  id="participant-phone"
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-slate-900 focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 disabled:opacity-60"
                  placeholder="+254 7xx xxx xxx"
                  disabled={saving}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-bold text-slate-700">
                  Country of residence <span className="text-red-600">*</span>
                </label>
                <p className="text-xs text-slate-500">
                  Suggested from your connection:{countryLoading
                    ? " detecting…"
                    : ` ${suggestedCountryName ?? "—"}`}
                  {suggestedCountry && suggestedCountryName && (
                    <button
                      type="button"
                      onClick={useSuggestedCountry}
                      className="ml-2 inline-flex items-center gap-1 text-xs font-bold text-[#0055b8] underline underline-offset-4 hover:text-[#003d7a]"
                    >
                      Use {suggestedCountryName}
                    </button>
                  )}
                </p>
                <select
                  id="participant-country"
                  value={country || suggestedCountry || ""}
                  onChange={(event) => handleCountryChange(event.target.value)}
                  className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-slate-900 focus:border-[#0055b8] focus:outline-none focus:ring-2 focus:ring-[#0055b8]/20 disabled:opacity-60"
                  disabled={saving}
                >
                  <option value="">Select your country</option>
                  {countryOptions}
                </select>
                {pricing?.error && (
                  <p className={ERROR_CLASS}>{pricing.error}</p>
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-[#003d7a] p-5 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#ffd966]">
                    Registration fee
                  </p>
                  <p className="mt-1 text-3xl font-black">
                    {priceDisplay?.label ?? "Loading…"}
                  </p>
                  <p className="mt-1 text-sm text-blue-100">
                    {priceDisplay?.note}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-blue-100 uppercase tracking-wider">
                    Locked at payment
                  </span>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={() => setAcceptTerms(!acceptTerms)}
                  className="h-5 w-5 rounded border-slate-300 text-[#0055b8] focus:ring-[#0055b8] mt-0.5 shrink-0"
                />
                <span className="text-sm text-slate-600 leading-relaxed">
                  I confirm that the country selected is my country of residence
                  and understand the fee is based on it.
                </span>
              </label>
            </section>

            {paymentError && <p className={ERROR_CLASS}>{paymentError}</p>}

            <button
              type="submit"
              disabled={saving || !pricing?.ok}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-6 py-4 text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                saving || !pricing?.ok
                  ? "bg-slate-200 text-slate-500"
                  : "bg-[#0055b8] text-white hover:bg-[#003d7a] shadow-lg shadow-blue-900/10"
              }`}
            >
              {saving ? "Creating registration…" : `Proceed to payment (${
                priceDisplay?.label ?? formatShortPrice(0)
              })`}
              <ArrowRight size={18} />
            </button>
          </form>
        </article>

        {paymentData && step === "payment" && (
          <article className="mt-8 rounded-3xl bg-[#003d7a] p-6 text-white shadow-xl sm:p-10">
            <h2 className="text-2xl font-black sm:text-3xl">Complete your payment</h2>
            <p className="mt-2 text-blue-100">
              You will be redirected to Paystack to pay securely with card, bank
              transfer, or mobile money.
            </p>
            <div className="mt-6 rounded-xl bg-white/10 p-5 ring-1 ring-white/10">
              <p className="text-sm font-medium text-blue-100">Amount</p>
              <p className="mt-1 text-3xl font-black">
                {formatPrice(paymentData.amount, paymentData.currency)}
              </p>
              {paymentData.countryName && (
                <p className="mt-1 text-xs text-blue-200">
                  Category: {paymentData.category} &middot; {paymentData.countryName}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={openPayment}
              disabled={!paymentData.authorizationUrl}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-6 py-4 text-sm font-black text-[#0055b8] transition-colors hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Pay now with Paystack
              <ExternalLink size={18} />
            </button>
            <p className="mt-4 text-xs text-blue-200">
              Your registration amount is locked. Changing your country after
              starting payment will require a new registration.
            </p>
          </article>
        )}
      </main>
      <Footer />
    </div>
  );
}
