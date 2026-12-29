import { COUNTRY_GROUPS, getCountryName, normalizeCountryCode, parseCountryList } from "./countries";

export type PricingCategory = "local" | "international";
export type PricingScope = { kind: "all" } | { kind: "eligible"; entries: string[] };
export type PricingResolutionCategory = PricingCategory | "standard";

export interface PricingTier {
  price: number;
  currency: string;
  scope?: PricingScope;
}

export interface EventPricing {
  enabled: boolean;
  defaultCategory: PricingCategory;
  tiers: {
    local: PricingTier;
    international: PricingTier;
  };
}

export interface PricingResolution {
  ok: boolean;
  category: PricingResolutionCategory;
  amount: number;
  currency: string;
  tier?: PricingTier;
  pricingEnabled: boolean;
  country: string | null;
  countryName: string | null;
  countryScope: PricingScope;
  error?: string;
}

export const countryMatchesScope = (
  countryCode: string | null | undefined,
  tier?: PricingTier,
): boolean => {
  if (!tier) return false;
  if (!tier.scope) return false;
  if (!countryCode) return tier.scope.kind === "all";

  if (tier.scope.kind === "all") return true;

  const entries = tier.scope.entries ?? [];
  if (entries.length === 0) return false;

  return entries.some((entry) => {
    const normalized = entry.trim().toUpperCase();
    if (!normalized) return false;
    if (normalized === "ALL") return true;
    if (normalized === countryCode) return true;
    const group = COUNTRY_GROUPS[normalized.toLowerCase()];
    return group ? group.includes(countryCode) : false;
  });
};

export const normalizePricingTier = (
  value: unknown,
  fallbackCurrency: string,
): PricingTier | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const price =
    typeof raw.price === "number" && Number.isFinite(raw.price)
      ? raw.price
      : Number(raw.price) || 0;
  const currency =
    typeof raw.currency === "string" && raw.currency.trim()
      ? raw.currency.trim().toUpperCase()
      : fallbackCurrency;
  let scope: PricingScope | undefined;
  if (Array.isArray(raw.countries)) {
    scope = { kind: "eligible", entries: parseCountryList(raw.countries) };
  } else if (raw.countries === "all") {
    scope = { kind: "all" };
  } else if (raw.allCountries === true) {
    scope = { kind: "all" };
  }
  return { price, currency, scope };
};

export const formatPrice = (
  amount: number,
  currency?: string | null,
): string => {
  const formattedCurrency = currency ?? "KES";
  if (!Number.isFinite(amount)) return "Price TBA";
  if (amount <= 0) return "Free";
  const value = amount.toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
  return `${formattedCurrency} ${value}`;
};

export const formatShortPrice = (
  amount: number,
  currency?: string | null,
): string => {
  if (!Number.isFinite(amount)) return "Price TBA";
  if (amount <= 0) return "Free";
  const formattedCurrency = currency ?? "KES";
  return `${formattedCurrency} ${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
};

export const categoryLabel = (category: PricingResolutionCategory): string => {
  switch (category) {
    case "local":
      return "Local";
    case "international":
      return "International";
    case "standard":
      return "Registration";
    default:
      return "Registration";
  }
};

export const resolveEventPricing = (
  event: { registration?: unknown },
  country: string | null | undefined,
): PricingResolution => {
  const normalizedCountry = normalizeCountryCode(country);

  const defaultResult = (category: PricingResolutionCategory): PricingResolution => ({
    ok: false,
    category,
    amount: 0,
    currency: "",
    pricingEnabled: false,
    country: normalizedCountry,
    countryName: getCountryName(normalizedCountry),
    countryScope: { kind: "eligible", entries: [] },
    error: "Pricing not configured for this event.",
  });

  const registration =
    event && typeof event === "object" ? (event as { registration?: unknown }).registration : undefined;
  if (!registration || typeof registration !== "object") {
    return defaultResult("standard");
  }

  const reg = registration as {
    fee?: unknown;
    currency?: unknown;
    pricing?: { enabled?: unknown } | null;
  };
  const fee =
    typeof reg.fee === "number" && Number.isFinite(reg.fee) ? reg.fee : Number(reg.fee) || 0;
  const fallbackCurrency =
    typeof reg.currency === "string" && reg.currency.trim()
      ? reg.currency.trim()
      : "KES";

  if (!reg.pricing || typeof reg.pricing !== "object") {
    return {
      ok: true,
      category: "standard",
      amount: fee,
      currency: fallbackCurrency,
      tier: undefined,
      pricingEnabled: false,
      country: normalizedCountry,
      countryName: getCountryName(normalizedCountry),
      countryScope: { kind: "eligible", entries: [] },
    };
  }

  const pricing = reg.pricing as {
    enabled?: unknown;
    defaultCategory?: PricingResolutionCategory | string;
    tiers?: { local?: unknown; international?: unknown };
  };
  if (!pricing.enabled) {
    return {
      ok: true,
      category: "standard",
      amount: fee,
      currency: fallbackCurrency,
      tier: undefined,
      pricingEnabled: false,
      country: normalizedCountry,
      countryName: getCountryName(normalizedCountry),
      countryScope: { kind: "eligible", entries: [] },
    };
  }

  const tiers = pricing.tiers;
  if (!tiers || typeof tiers !== "object") {
    return {
      ...defaultResult(
        (pricing.defaultCategory ?? "local") as PricingResolutionCategory,
      ),
      amount: fee,
      currency: fallbackCurrency,
    };
  }

  const selectTier = (category: PricingCategory): PricingResolution => {
    const tier =
      category === "local" ? tiers.local : tiers.international;
    const normalizedTier = tier as PricingTier | undefined;
    if (
      !normalizedTier ||
      !Number.isFinite(normalizedTier.price) ||
      normalizedTier.price < 0 ||
      !normalizedTier.currency
    ) {
      return {
        ok: false,
        category,
        amount: 0,
        currency: normalizedTier?.currency ?? fallbackCurrency,
        pricingEnabled: true,
        country: normalizedCountry,
        countryName: getCountryName(normalizedCountry),
        countryScope: normalizedTier?.scope ?? { kind: "eligible", entries: [] },
        error: `${categoryLabel(category)} pricing is not configured.`,
      };
    }
    return {
      ok: true,
      category,
      amount: normalizedTier.price,
      currency: normalizedTier.currency,
      tier: normalizedTier,
      pricingEnabled: true,
      country: normalizedCountry,
      countryName: getCountryName(normalizedCountry),
      countryScope: normalizedTier.scope ?? { kind: "eligible", entries: [] },
    };
  };

  const defaultCategory =
    typeof pricing.defaultCategory === "string" &&
    (pricing.defaultCategory === "local" || pricing.defaultCategory === "international")
      ? pricing.defaultCategory
      : "local";

  if (normalizedCountry) {
    if (countryMatchesScope(normalizedCountry, tiers.local as PricingTier | undefined)) {
      return selectTier("local");
    }
    if (
      countryMatchesScope(
        normalizedCountry,
        tiers.international as PricingTier | undefined,
      )
    ) {
      return selectTier("international");
    }

    const selectedTier =
      tiers[defaultCategory === "local" ? "local" : "international"] as
        | PricingTier
        | undefined;
    return {
      ok: false,
      category: defaultCategory,
      amount: 0,
      currency: selectedTier?.currency ?? fallbackCurrency,
      pricingEnabled: true,
      country: normalizedCountry,
      countryName: getCountryName(normalizedCountry),
      countryScope: selectedTier?.scope ?? { kind: "eligible", entries: [] },
      error:
        "Your country of residence is not eligible for any pricing tier on this event. Contact us before registering.",
    };
  }

  return selectTier(defaultCategory);
};

export interface BuildPricingInput {
  enabled: boolean;
  defaultCategory: PricingCategory;
  localPrice: string;
  localCurrency: string;
  localCountries: string;
  localAllCountries: boolean;
  internationalPrice: string;
  internationalCurrency: string;
  internationalCountries: string;
  internationalAllCountries: boolean;
}

export interface BuildPricingResult {
  pricing?: EventPricing;
  errors: Record<string, string>;
}

export const buildEventPricing = (
  input: BuildPricingInput,
): BuildPricingResult => {
  const errors: Record<string, string> = {};
  const categoryLabelMap = { local: "Local", international: "International" };

  const parsePrice = (value: string, field: PricingCategory): number | null => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors[field] = `${categoryLabelMap[field]} price must be a valid non-negative number.`;
      return null;
    }
    return parsed;
  };

  const parseCurrency = (value: string, field: PricingCategory): string | null => {
    const trimmed = value.trim().toUpperCase();
    if (!trimmed) {
      errors[field] = `${categoryLabelMap[field]} currency is required.`;
      return null;
    }
    if (!/^[A-Z]{3}$/.test(trimmed)) {
      errors[field] = `${categoryLabelMap[field]} currency must be a three-letter currency code (e.g. KES, USD).`;
      return null;
    }
    return trimmed;
  };

  const parseTier = (
    price: string | null,
    currency: string | null,
    countries: string[],
    allCountries: boolean,
    category: PricingCategory,
  ): PricingTier | null => {
    let parsedPrice: number | null = null;
    if (!allCountries) {
      parsedPrice = parsePrice(price ?? "", category);
      if (parsedPrice === null && (price ?? "").trim() !== "") return null;
    } else {
      parsedPrice = parsePrice(price ?? "", category);
    }
    const parsedCurrency = parseCurrency(currency ?? "", category);
    if (parsedCurrency === null) return null;
    if (parsedPrice === null) parsedPrice = 0;
    let scope: PricingScope | undefined;
    if (allCountries || countries.length === 0) {
      scope = { kind: "all" };
    } else {
      scope = { kind: "eligible", entries: countries };
    }
    return { price: parsedPrice, currency: parsedCurrency, scope };
  };

  if (!input.enabled) {
    return { errors };
  }

  const localCountries = parseCountryList(input.localCountries);
  const internationalCountries = parseCountryList(input.internationalCountries);

  const localTier = parseTier(
    input.localPrice,
    input.localCurrency,
    localCountries,
    input.localAllCountries,
    "local",
  );
  const internationalTier = parseTier(
    input.internationalPrice,
    input.internationalCurrency,
    internationalCountries,
    input.internationalAllCountries,
    "international",
  );

  if (!localTier || !internationalTier) {
    return { errors };
  }

  if (localTier.scope?.kind !== "all" && localTier.scope?.entries.length === 0) {
    errors.localCountries = "Local pricing must cover at least one country or country group.";
  }

  if (
    internationalTier.scope?.kind !== "all" &&
    internationalTier.scope?.entries.length === 0
  ) {
    errors.internationalCountries = "International pricing must cover at least one country or country group.";
  }

  const invalidCountries = (
    [...localCountries, ...internationalCountries].filter(
      (entry) => entry !== "ALL" && !/^[A-Z]{2}$/.test(entry) && !COUNTRY_GROUPS[entry.toLowerCase()],
    )
  );
  if (invalidCountries.length > 0) {
    errors.internationalCountries = `Invalid country or group: ${invalidCountries.join(", ")}.`;
    errors.localCountries = errors.localCountries
      ? `${errors.localCountries} ${errors.internationalCountries}`
      : errors.internationalCountries;
    delete errors.internationalCountries;
  }

  if (
    (input.defaultCategory === "local" && !localTier) ||
    (input.defaultCategory === "international" && !internationalTier)
  ) {
    errors.defaultCategory = "Default category is not configured.";
  }

  if (Object.keys(errors).length > 0) return { errors };

  return {
    pricing: {
      enabled: true,
      defaultCategory: input.defaultCategory,
      tiers: {
        local: localTier as PricingTier,
        international: internationalTier as PricingTier,
      },
    },
    errors: {},
  };
};

export const getEventPricingSummary = (
  event: { registration?: unknown },
): {
  enabled: boolean;
  category: PricingResolutionCategory;
  amount: number;
  currency: string;
} | null => {
  const registration =
    event && typeof event === "object"
      ? (event as { registration?: unknown }).registration
      : undefined;
  if (!registration || typeof registration !== "object") return null;

  const reg = registration as {
    fee?: unknown;
    currency?: unknown;
    pricing?: { enabled?: unknown } | null;
  };
  const fee =
    typeof reg.fee === "number" && Number.isFinite(reg.fee) ? reg.fee : Number(reg.fee) || 0;
  const fallbackCurrency =
    typeof reg.currency === "string" && reg.currency.trim() ? reg.currency.trim() : "KES";

  if (!reg.pricing || typeof reg.pricing !== "object" || !reg.pricing.enabled) {
    return {
      enabled: false,
      category: "standard",
      amount: fee,
      currency: fallbackCurrency,
    };
  }

  const pricing = reg.pricing as {
    defaultCategory?: unknown;
    tiers?: { local?: { price?: unknown; currency?: unknown }; international?: { price?: unknown; currency?: unknown } };
  };
  const defaultCategory =
    typeof pricing.defaultCategory === "string" &&
    (pricing.defaultCategory === "local" || pricing.defaultCategory === "international")
      ? pricing.defaultCategory
      : "local";
  const tier =
    defaultCategory === "local" ? pricing.tiers?.local : pricing.tiers?.international;

  return {
    enabled: true,
    category: defaultCategory,
    amount:
      typeof tier?.price === "number" && Number.isFinite(tier.price) ? tier.price : 0,
    currency:
      typeof tier?.currency === "string" && tier.currency.trim()
        ? tier.currency
        : fallbackCurrency,
  };
};
