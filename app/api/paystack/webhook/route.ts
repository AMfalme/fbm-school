import { NextResponse } from "next/server";
import { db } from "@/app/lib/firebase";
import { doc, setDoc, serverTimestamp, collection, query, where, getDocs } from "firebase/firestore";
import crypto from "crypto";

type PaystackWebhookData = {
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
  paid_at?: string;
  gateway_response?: string;
  channel?: string;
  ip_address?: string;
  authorization?: unknown;
  customer?: { email?: string };
  card?: unknown;
  metadata?: {
    type?: string;
    donorName?: string;
    donationType?: string;
    participantName?: string;
    participantEmail?: string;
    eventTitle?: string;
    eventLocation?: string;
  };
  donationType?: string;
};

// Production webhook endpoint
// Configure this URL in your Paystack dashboard: https://dashboard.paystack.com/#/settings/developer
// Webhook URL: https://your-domain.com/api/paystack/webhook
export async function POST(request: Request) {
  console.log("🪝 PAYSTACK WEBHOOK ENDPOINT CALLED");
  try {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    const webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
    
    console.log("🔑 Secret key configured:", !!secretKey);
    console.log("🔑 Webhook secret configured:", !!webhookSecret);
    
    if (!secretKey) {
      console.error("PAYSTACK_SECRET_KEY is not configured");
      return NextResponse.json(
        { error: "Payment service is not configured" },
        { status: 500 }
      );
    }

    // Get the raw body for signature verification
    const body = await request.text();
    console.log("📦 Webhook body received (first 200 chars):", body.substring(0, 200));
    
    // Verify webhook signature if secret is configured
    if (webhookSecret) {
      const paystackSignature = request.headers.get("x-paystack-signature");
      
      if (!paystackSignature) {
        console.error("Missing webhook signature");
        return NextResponse.json(
          { error: "Invalid webhook signature" },
          { status: 401 }
        );
      }

      // Verify the signature
      const hash = crypto
        .createHmac("sha512", webhookSecret)
        .update(body)
        .digest("hex");

      if (hash !== paystackSignature) {
        console.error("Invalid webhook signature");
        return NextResponse.json(
          { error: "Invalid webhook signature" },
          { status: 401 }
        );
      }
    }
    
    const event = JSON.parse(body);
    console.log("📊 Webhook event type:", event.event);
    console.log("📊 Full webhook event:", JSON.stringify(event, null, 2));

    const transaction = event.data as PaystackWebhookData;
    const metadata = (transaction?.metadata ?? {}) as { type?: string; donorName?: string; donationType?: string; };
    const isRegistrationPayment = metadata.type === "event_registration";

    if (isRegistrationPayment) {
      const statusMessage =
        event.event === "charge.success"
          ? "Payment completed successfully"
          : event.event === "charge.failed"
            ? transaction.gateway_response || "Payment failed"
            : event.event === "charge.pending" || event.event === "transfer.pending"
              ? "Payment is being processed"
              : "Payment was cancelled or reversed";

      await updateRegistrationStatus(
        transaction.reference!,
        event.event,
        statusMessage,
        transaction,
      );

      if (event.event === "charge.success") {
        try {
          const emailResponse = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"}/api/send-email`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              subject: "Event Registration Confirmed - Freedom Baptist Mission",
              template: "event-registration-confirmation",
              data: {
                participantName: transaction.metadata?.participantName,
                participantEmail: transaction.metadata?.participantEmail,
                eventTitle: transaction.metadata?.eventTitle,
                eventLocation: transaction.metadata?.eventLocation,
                amount: (transaction.amount! / 100).toFixed(2),
                currency: transaction.currency,
                reference: transaction.reference,
              },
            }),
          });
          if (!emailResponse.ok) {
            console.error("❌ Failed to send registration confirmation email.");
          }
        } catch (emailError) {
          console.error("❌ Error sending registration confirmation email:", emailError);
        }

        try {
          const notificationRef = doc(collection(db, "notifications"));
          await setDoc(notificationRef, {
            type: "new_event_registration",
            title: "New Event Registration",
            message: `${transaction.metadata?.participantName} registered for ${transaction.metadata?.eventTitle} (${transaction.currency} ${(transaction.amount! / 100).toFixed(2)})`,
            read: false,
            link: "/admin/events",
            createdAt: serverTimestamp(),
          });
        } catch (notificationError) {
          console.error("❌ Error creating registration notification:", notificationError);
        }
      }

      return NextResponse.json({ received: true }, { status: 200 });
    }

    // Handle different event types
    if (event.event === "charge.success") {
      const transaction = event.data;
      
      console.log("✅ Processing charge.success for reference:", transaction.reference);
      // Update transaction status to success
      await updateTransactionStatus(
        transaction.reference,
        "success",
        "Payment completed successfully",
        transaction
      );
      
      // Send confirmation email to donor
      await sendDonationConfirmationEmail(transaction);
      
    } else if (event.event === "charge.failed") {
      const transaction = event.data;
      
      // Update transaction status to failed
      await updateTransactionStatus(
        transaction.reference,
        "failed",
        transaction.gateway_response || "Payment failed",
        transaction
      );
      
    } else if (event.event === "charge.pending" || event.event === "transfer.pending") {
      const transaction = event.data;
      
      // Update transaction status to pending
      await updateTransactionStatus(
        transaction.reference,
        "pending",
        "Payment is being processed",
        transaction
      );
      
    } else if (event.event === "charge.cancelled" || event.event === "charge.reversed") {
      const transaction = event.data;
      
      // Update transaction status to cancelled
      await updateTransactionStatus(
        transaction.reference,
        "cancelled",
        "Payment was cancelled or reversed",
        transaction
      );
    }

    // Always return 200 to acknowledge receipt
    return NextResponse.json({ received: true }, { status: 200 });
    
  } catch (error) {
    console.error("Error processing Paystack webhook:", error);
    // Still return 200 to prevent Paystack from retrying
    return NextResponse.json(
      { received: true, error: "Processed with errors" },
      { status: 200 }
    );
  }
}

async function updateTransactionStatus(
  reference: string,
  status: string,
  statusMessage: string,
  transactionData: PaystackWebhookData
) {
  try {
    // Find the transaction by reference
    const donationsRef = collection(db, "donations");
    const q = query(donationsRef, where("reference", "==", reference));
    const querySnapshot = await getDocs(q);
    
    if (!querySnapshot.empty) {
      const docRef = querySnapshot.docs[0].ref;
      
      // Update the transaction
      await setDoc(docRef, {
        status: status,
        statusMessage: statusMessage,
        updatedAt: serverTimestamp(),
        paidAt: transactionData.paid_at ? new Date(transactionData.paid_at) : serverTimestamp(),
        gatewayResponse: transactionData.gateway_response,
        channel: transactionData.channel,
        ipAddress: transactionData.ip_address,
      }, { merge: true });
      
      console.log(`Transaction ${reference} updated to status: ${status}`);
    } else {
      // If transaction not found, create it (for webhook-only scenarios)
      const newDonationRef = doc(collection(db, "donations"));
      await setDoc(newDonationRef, {
        reference: transactionData.reference,
        amount: transactionData.amount! / 100,
        currency: transactionData.currency,
        status: status,
        statusMessage: statusMessage,
        donorName: transactionData.metadata?.donorName || "Anonymous",
        donorEmail: transactionData.customer?.email,
        paymentMethod: "paystack",
        paymentType: transactionData.metadata?.donationType || "one-time",
        paidAt: transactionData.paid_at ? new Date(transactionData.paid_at) : serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        gatewayResponse: transactionData.gateway_response,
        channel: transactionData.channel,
        ipAddress: transactionData.ip_address,
      });
      
      console.log(`New transaction ${reference} created with status: ${status}`);
    }
  } catch (error) {
    console.error("Error updating transaction status:", error);
  }
}

async function updateRegistrationStatus(
  reference: string,
  eventType: string,
  statusMessage: string,
  transactionData: PaystackWebhookData,
) {
  try {
    const registrationsRef = collection(db, "registrations");
    const q = query(registrationsRef, where("paystackReference", "==", reference));
    const querySnapshot = await getDocs(q);

    if (!querySnapshot.empty) {
      const docRef = querySnapshot.docs[0].ref;
      const existing = querySnapshot.docs[0].data();
      const status =
        eventType === "charge.success"
          ? "paid"
          : eventType === "charge.failed"
            ? "failed"
            : eventType === "charge.pending" || eventType === "transfer.pending"
              ? "pending_payment"
              : "cancelled";

      await setDoc(docRef, {
        status,
        statusMessage,
        paidAt:
          eventType === "charge.success" && transactionData.paid_at
            ? new Date(transactionData.paid_at)
            : existing.paidAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
        gatewayResponse: transactionData.gateway_response,
        channel: transactionData.channel,
        authorization: transactionData.authorization,
        customer: transactionData.customer,
        card: transactionData.card,
        metadata: transactionData.metadata,
        paystackAmount: transactionData.amount! / 100,
        paystackCurrency: transactionData.currency,
      }, { merge: true });

      console.log(`Registration ${reference} updated to status: ${status}`);
    } else {
      console.log(`No registration found for reference: ${reference}`);
    }
  } catch (error) {
    console.error("Error updating registration status:", error);
  }
}

async function sendDonationConfirmationEmail(transaction: PaystackWebhookData) {
  try {
    const donorName = transaction.metadata?.donorName || "Anonymous";
    const amount = (transaction.amount! / 100).toFixed(2);
    const reference = transaction.reference;
    const currency = transaction.currency;

    // Call the email API endpoint - recipients will be fetched from settings
    const emailResponse = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"}/api/send-email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        subject: "New Donation Received - Freedom Baptist Mission",
        template: "donation-confirmation",
        data: {
          donorName: donorName,
          amount: amount,
          reference: reference,
          currency: currency,
        },
      }),
    });

    if (emailResponse.ok) {
      await emailResponse.json();
    } else {
      await emailResponse.json();
    }
  } catch (error) {
    console.error("Error sending confirmation email:", error);
  }
}
