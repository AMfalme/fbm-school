import { NextResponse } from "next/server";
import { db } from "../../../../lib/firebase";
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import {
  verifyPaystackTransaction,
  isPaystackSuccess,
} from "../../../../lib/paystack";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ reference: string }> }
) {
  console.log("🔍 PAYSTACK VERIFY ENDPOINT CALLED");
  try {
    const { reference } = await params;
    console.log("📋 Verifying reference:", reference);

    if (!reference) {
      return NextResponse.json(
        { error: "Transaction reference is required" },
        { status: 400 }
      );
    }

    // Get Paystack secret key from environment
    const secretKey = process.env.PAYSTACK_SECRET_KEY;

    if (!secretKey) {
      console.error("❌ PAYSTACK_SECRET_KEY is not configured");
      return NextResponse.json(
        { error: "Payment service is not configured" },
        { status: 500 }
      );
    }

    // Verify transaction with Paystack
    console.log("📡 Calling Paystack verify API...");
    const transaction = await verifyPaystackTransaction(reference);

    console.log("✅ Paystack verification successful, transaction status:", transaction.status);

    // First check whether this reference belongs to an event registration.
    const registrationsRef = collection(db, "registrations");
    const regQuery = query(registrationsRef, where("paystackReference", "==", reference));
    const regSnapshot = await getDocs(regQuery);

    if (!regSnapshot.empty) {
      const registrationRef = regSnapshot.docs[0].ref;
      const existing = regSnapshot.docs[0].data();

      if (existing.status === "paid") {
        console.log("ℹ️ Registration already paid:", registrationRef.id);
        return NextResponse.json({
          success: true,
          status: "success",
          type: "event_registration",
          registrationId: registrationRef.id,
          amount: existing.amount,
          currency: existing.currency,
          eventId: existing.eventId,
          eventTitle: existing.eventTitle,
          paidAt: existing.paidAt,
        });
      }

      const statusMessage =
        transaction.status === "success"
          ? "Payment completed successfully"
          : transaction.status === "failed"
            ? transaction.gatewayResponse || "Payment failed"
            : transaction.status === "pending"
              ? "Payment is being processed"
              : `Payment ${transaction.status}`;

      await setDoc(
        registrationRef,
        {
          status: transaction.status === "success" ? "paid" : transaction.status,
          statusMessage,
          paidAt: transaction.paidAt
            ? new Date(transaction.paidAt)
            : existing.paidAt ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
          gatewayResponse: transaction.gatewayResponse,
          channel: transaction.channel,
          authorization: transaction.authorization,
          customer: transaction.customer,
          card: transaction.card,
          metadata: transaction.metadata,
          paystackAmount: transaction.amount,
          paystackCurrency: transaction.currency,
        },
        { merge: true },
      );

      if (isPaystackSuccess(transaction)) {
        try {
          const emailResponse = await fetch(
            `${process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"}/api/send-email`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                subject: "Event Registration Confirmed - Freedom Baptist Mission",
                template: "event-registration-confirmation",
                data: {
                  participantName: existing.participantName,
                  participantEmail: existing.participantEmail,
                  eventTitle: existing.eventTitle,
                  eventLocation: existing.eventLocation,
                  amount: existing.amount,
                  currency: existing.currency,
                  reference: transaction.reference,
                },
              }),
            },
          );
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
            message: `${existing.participantName} registered for ${existing.eventTitle} (${existing.currency} ${existing.amount.toFixed(2)})`,
            read: false,
            link: "/admin/events",
            createdAt: serverTimestamp(),
          });
        } catch (notificationError) {
          console.error("❌ Error creating registration notification:", notificationError);
        }
      }

      return NextResponse.json({
        success: true,
        status: transaction.status,
        type: "event_registration",
        registrationId: registrationRef.id,
        amount: transaction.amount,
        currency: transaction.currency,
        paidAt: transaction.paidAt,
        customer: transaction.customer,
      });
    }

    // Existing donation handling below...
    try {
      const donationsRef = collection(db, "donations");
    const q = query(donationsRef, where("reference", "==", transaction.reference));
    const querySnapshot = await getDocs(q);

    // Determine status message based on Paystack response
    let statusMessage = "";
    if (transaction.status === "success") {
      statusMessage = "Payment completed successfully";
    } else if (transaction.status === "failed") {
      statusMessage = transaction.gatewayResponse || "Payment failed";
    } else if (transaction.status === "pending") {
      statusMessage = "Payment is being processed";
    } else if (transaction.status === "cancelled" || transaction.status === "reversed") {
      statusMessage = "Payment was cancelled or reversed";
    } else {
      statusMessage = transaction.gatewayResponse || `Payment ${transaction.status}`;
    }

    if (!querySnapshot.empty) {
      const docRef = querySnapshot.docs[0].ref;
      await setDoc(docRef, {
        status: transaction.status,
        statusMessage,
        amount: transaction.amount,
        currency: transaction.currency,
        donorName: transaction.metadata?.donorName || "Anonymous",
        donorEmail: transaction.customer?.email,
        paymentMethod: "paystack",
        paymentType: transaction.metadata?.donationType || "one-time",
        paidAt: transaction.paidAt ? new Date(transaction.paidAt) : serverTimestamp(),
        updatedAt: serverTimestamp(),
        gatewayResponse: transaction.gatewayResponse,
        channel: transaction.channel,
        authorization: transaction.authorization,
        customer: transaction.customer,
        metadata: transaction.metadata,
        card: transaction.card,
      }, { merge: true });
    } else {
      const donationRef = doc(collection(db, "donations"));
      await setDoc(donationRef, {
        reference: transaction.reference,
        amount: transaction.amount,
        currency: transaction.currency,
        status: transaction.status,
        statusMessage,
        donorName: transaction.metadata?.donorName || "Anonymous",
        donorEmail: transaction.customer?.email,
        paymentMethod: "paystack",
        paymentType: transaction.metadata?.donationType || "one-time",
        paidAt: transaction.paidAt ? new Date(transaction.paidAt) : serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        gatewayResponse: transaction.gatewayResponse,
        channel: transaction.channel,
        authorization: transaction.authorization,
        customer: transaction.customer,
        metadata: transaction.metadata,
        card: transaction.card,
      });
    }

    // Send email notification for successful payments
    if (transaction.status === "success") {
      console.log("📧 Payment successful, sending email notification...");
      try {
        const emailResponse = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000"}/api/send-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            subject: "New Donation Received - Freedom Baptist Mission",
            template: "donation-confirmation",
            data: {
              donorName: transaction.metadata?.donorName || "Anonymous",
              amount: (transaction.amount / 100).toFixed(2),
              reference: transaction.reference,
              currency: transaction.currency,
            },
          }),
        });

        if (emailResponse.ok) {
          const emailResult = await emailResponse.json();
          console.log("✅ Email sent successfully:", emailResult.sentCount, "recipients");
        } else {
          const errorData = await emailResponse.json();
          console.error("❌ Failed to send email:", errorData);
        }
      } catch (emailError) {
        console.error("❌ Error sending email:", emailError);
      }

      // Create notification for admin
      console.log("🔔 Creating admin notification...");
      const notificationRef = doc(collection(db, "notifications"));
      await setDoc(notificationRef, {
        type: "new_donation",
        title: "New Donation Received",
        message: `${transaction.metadata?.donorName || "Anonymous"} donated ${transaction.currency} ${(transaction.amount / 100).toFixed(2)}`,
        read: false,
        link: "/admin/donations",
        createdAt: serverTimestamp(),
      });
      console.log("✅ Admin notification created");
    }
  } catch (firebaseError) {
      console.error("❌ Error saving donation to Firestore:", firebaseError);
      // Don't fail the request if Firestore save fails
    }

    // Return transaction status
    return NextResponse.json({
      success: true,
      status: transaction.status,
      reference: transaction.reference,
      amount: transaction.amount,
      currency: transaction.currency,
      paidAt: transaction.paidAt,
      customer: transaction.customer,
    });
  } catch (error) {
    console.error("Error verifying Paystack transaction:", error);
    return NextResponse.json(
      { error: "Failed to verify payment. Please try again." },
      { status: 500 }
    );
  }
}