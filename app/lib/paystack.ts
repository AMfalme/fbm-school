
export interface PaystackInitializeInput {
  email: string;
  amount: number;
  currency: string;
  reference: string;
  metadata?: Record<string, unknown>;
  callbackUrl?: string;
}

export interface PaystackTransaction {
  reference: string;
  status: string;
  amount: number;
  currency: string;
  paidAt?: string;
  customer?: Record<string, unknown>;
  gatewayResponse?: string;
  channel?: string;
  authorization?: Record<string, unknown>;
  card?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export const paystackAmountInMinorUnits = (amount: number): number =>
  Math.round(amount * 100);

export const initializePaystackTransaction = async (
  input: PaystackInitializeInput,
): Promise<{
  reference: string;
  authorizationUrl: string;
  accessCode: string;
  currency: string;
}> => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Payment service is not configured");
  }

  const amountInMinorUnits = paystackAmountInMinorUnits(input.amount);
  if (!Number.isFinite(amountInMinorUnits) || amountInMinorUnits <= 0) {
    throw new Error("Invalid amount");
  }

  const baseUrl =
    process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: input.email,
      amount: amountInMinorUnits,
      reference: input.reference,
      currency: input.currency,
      metadata: input.metadata ?? {},
      callback_url: input.callbackUrl ?? `${baseUrl}/`,
    }),
  });

  const data = await response.json();
  if (!response.ok || !data.status || !data.data) {
    const message = data?.message || "Failed to initialize payment";
    throw new Error(message);
  }

  return {
    reference: data.data.reference || input.reference,
    authorizationUrl: data.data.authorization_url,
    accessCode: data.data.access_code,
    currency: input.currency,
  };
};

export const verifyPaystackTransaction = async (
  reference: string,
): Promise<PaystackTransaction> => {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Payment service is not configured");
  }

  const response = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
  });

  const data = await response.json();
  if (!response.ok || !data.status || !data.data) {
    throw new Error(data?.message || "Failed to verify payment");
  }

  const transaction = data.data;
  return {
    reference: transaction.reference,
    status: transaction.status,
    amount: Number(transaction.amount) / 100,
    currency: transaction.currency,
    paidAt: transaction.paid_at,
    customer: transaction.customer,
    gatewayResponse: transaction.gateway_response,
    channel: transaction.channel,
    authorization: transaction.authorization,
    card: transaction.card,
    metadata: transaction.metadata,
  };
};

export const isPaystackSuccess = (transaction: PaystackTransaction): boolean =>
  transaction.status === "success";
