import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { subject, template, data, recipients } = body;

    if (!subject) {
      return NextResponse.json(
        { error: "Missing required fields: subject is required" },
        { status: 400 }
      );
    }

    // Get email configuration from environment variables
    const emailHost = process.env.EMAIL_HOST;
    const emailPort = parseInt(process.env.EMAIL_PORT || "587");
    const emailUser = process.env.EMAIL_USER;
    const emailPassword = process.env.EMAIL_PASSWORD;
    const emailFrom = process.env.EMAIL_FROM || emailUser;

    if (!emailHost || !emailUser || !emailPassword) {
      return NextResponse.json(
        { error: "Email service is not configured" },
        { status: 500 }
      );
    }

    // Fetch recipients from settings if not provided
    let emailRecipients = recipients;
    if (!emailRecipients || emailRecipients.length === 0) {
      const { doc, getDoc } = await import("firebase/firestore");
      const { db } = await import("@/app/lib/firebase");
      
      try {
        const settingsRef = doc(db, "settings", "configuration");
        const snapshot = await getDoc(settingsRef);
        if (snapshot.exists()) {
          const settingsData = snapshot.data();
          emailRecipients = settingsData.emailRecipients || [];
        }
      } catch (error) {
        console.error("Error fetching email recipients:", error);
      }
    }

    if (!emailRecipients || emailRecipients.length === 0) {
      return NextResponse.json(
        { error: "No email recipients configured" },
        { status: 400 }
      );
    }

    // Create nodemailer transporter
    const transporter = nodemailer.createTransport({
      host: emailHost,
      port: emailPort,
      secure: emailPort === 465, // true for 465, false for other ports
      auth: {
        user: emailUser,
        pass: emailPassword,
      },
    });

    // Generate email content based on template
    let htmlContent = "";
    let textContent = "";

    if (template === "donation-confirmation") {
      const donorName = data?.donorName || "Anonymous";
      const amount = data?.amount || "0.00";
      const reference = data?.reference || "N/A";
      const currency = data?.currency || "USD";

      htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Thank You for Your Donation</title>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #0055b8, #3b82f6); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
            .content { background: #f8fafc; padding: 30px; border-radius: 0 0 10px 10px; }
            .donation-details { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #0055b8; }
            .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
            .detail-label { font-weight: bold; color: #64748b; }
            .detail-value { color: #1e293b; font-weight: 600; }
            .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 2px solid #e5e7eb; color: #64748b; font-size: 12px; }
            .button { display: inline-block; background: #0055b8; color: white; padding: 12px 30px; text-decoration: none; border-radius: 8px; margin: 20px 0; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>🙏 Thank You for Your Generosity!</h1>
            <p>Freedom Baptist Mission</p>
          </div>
          <div class="content">
            <p>Dear ${donorName},</p>
            <p>Thank you for your generous donation to Freedom Baptist Mission. Your support helps us transform lives across Kenya and beyond through spreading the Gospel.</p>
            
            <div class="donation-details">
              <h2 style="margin-top: 0; color: #0055b8;">Donation Details</h2>
              <div class="detail-row">
                <span class="detail-label">Amount:</span>
                <span class="detail-value">${currency} ${amount}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Reference:</span>
                <span class="detail-value">${reference}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Status:</span>
                <span class="detail-value" style="color: #10b981;">✓ Payment Successful</span>
              </div>
            </div>

            <p>Your donation has been processed successfully. A receipt has been generated for this transaction.</p>
            
            <p>If you have any questions or need assistance, please don't hesitate to contact us at <a href="mailto:kenyafbmission@gmail.com">kenyafbmission@gmail.com</a>.</p>
            
            <p style="margin-top: 30px;">Blessings,<br><strong>The Freedom Baptist Mission Team</strong></p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Freedom Baptist Mission. All rights reserved.</p>
            <p>This is an automated message. Please do not reply to this email.</p>
          </div>
        </body>
        </html>
      `;

      textContent = `
        Thank You for Your Generosity!
        
        Dear ${donorName},
        
        Thank you for your generous donation to Freedom Baptist Mission. Your support helps us transform lives across Kenya and beyond through spreading the Gospel.
        
        Donation Details:
        - Amount: ${currency} ${amount}
        - Reference: ${reference}
        - Status: Payment Successful
        
        Your donation has been processed successfully.
        
        If you have any questions, please contact us at kenyafbmission@gmail.com.
        
        Blessings,
        The Freedom Baptist Mission Team
      `;
    } else if (template === "event-registration-confirmation") {
      const participantName = data?.participantName || "Participant";
      const eventTitle = data?.eventTitle || "Event";
      const eventLocation = data?.eventLocation || "Location TBA";
      const amount = data?.amount || "0.00";
      const currency = data?.currency || "KES";
      const reference = data?.reference || "N/A";

      htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Event Registration Confirmed</title>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #0055b8, #3b82f6); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
            .content { background: #f8fafc; padding: 30px; border-radius: 0 0 10px 10px; }
            .details { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #0055b8; }
            .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #e5e7eb; }
            .detail-label { font-weight: bold; color: #64748b; }
            .detail-value { color: #1e293b; font-weight: 600; }
            .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 2px solid #e5e7eb; color: #64748b; font-size: 12px; }
            .button { display: inline-block; background: #0055b8; color: white; padding: 12px 30px; text-decoration: none; border-radius: 8px; margin: 20px 0; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>✅ Registration Confirmed</h1>
            <p>Freedom Baptist Mission</p>
          </div>
          <div class="content">
            <p>Dear ${participantName},</p>
            <p>Thank you for registering for <strong>${eventTitle}</strong>. Your payment has been received and your registration is confirmed.</p>

            <div class="details">
              <h2 style="margin-top: 0; color: #0055b8;">Registration Details</h2>
              <div class="detail-row">
                <span class="detail-label">Event:</span>
                <span class="detail-value">${eventTitle}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Location:</span>
                <span class="detail-value">${eventLocation}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Amount:</span>
                <span class="detail-value">${currency} ${amount}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Reference:</span>
                <span class="detail-value">${reference}</span>
              </div>
              <div class="detail-row">
                <span class="detail-label">Status:</span>
                <span class="detail-value" style="color: #10b981;">✓ Payment Successful</span>
              </div>
            </div>

            <p>Please save this confirmation for your records. We look forward to seeing you at the event.</p>

            <p>If you have any questions, please contact us at <a href="mailto:kenyafbmission@gmail.com">kenyafbmission@gmail.com</a>.</p>

            <p style="margin-top: 30px;">Blessings,<br><strong>The Freedom Baptist Mission Team</strong></p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Freedom Baptist Mission. All rights reserved.</p>
            <p>This is an automated message. Please do not reply to this email.</p>
          </div>
        </body>
        </html>
      `;

      textContent = `
        Registration Confirmed - Freedom Baptist Mission

        Dear ${participantName},

        Thank you for registering for ${eventTitle}. Your payment has been received and your registration is confirmed.

        Registration Details:
        - Event: ${eventTitle}
        - Location: ${eventLocation}
        - Amount: ${currency} ${amount}
        - Reference: ${reference}
        - Status: Payment Successful

        Please save this confirmation for your records. We look forward to seeing you at the event.

        If you have any questions, please contact us at kenyafbmission@gmail.com.

        Blessings,
        The Freedom Baptist Mission Team
      `;
    } else if (template === "contact-notification") {
      const messageText = data?.message || "No message provided";
      
      htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>New Contact Message</title>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #0055b8, #3b82f6); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
            .content { background: #f8fafc; padding: 30px; border-radius: 0 0 10px 10px; }
            .message-box { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #0055b8; white-space: pre-wrap; }
            .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 2px solid #e5e7eb; color: #64748b; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>📧 New Contact Message</h1>
            <p>Freedom Baptist Mission</p>
          </div>
          <div class="content">
            <p>You have received a new contact message from your website.</p>
            
            <div class="message-box">
              ${messageText}
            </div>
            
            <p style="margin-top: 30px;">Please respond to this message as soon as possible.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Freedom Baptist Mission. All rights reserved.</p>
            <p>This is an automated message. Please do not reply to this email.</p>
          </div>
        </body>
        </html>
      `;

      textContent = `New Contact Message\n\n${messageText}\n\nPlease respond to this message as soon as possible.`;
    } else if (template === "partner-notification") {
      const messageText = data?.message || "No message provided";
      
      htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>New Partner Inquiry</title>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: linear-gradient(135deg, #0055b8, #3b82f6); color: white; padding: 30px; border-radius: 10px 10px 0 0; text-align: center; }
            .content { background: #f8fafc; padding: 30px; border-radius: 0 0 10px 10px; }
            .message-box { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; border-left: 4px solid #0055b8; white-space: pre-wrap; }
            .footer { text-align: center; margin-top: 30px; padding-top: 20px; border-top: 2px solid #e5e7eb; color: #64748b; font-size: 12px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>🤝 New Partner Inquiry</h1>
            <p>Freedom Baptist Mission</p>
          </div>
          <div class="content">
            <p>You have received a new partnership inquiry from your website.</p>
            
            <div class="message-box">
              ${messageText}
            </div>
            
            <p style="margin-top: 30px;">Please review this inquiry and respond as soon as possible.</p>
          </div>
          <div class="footer">
            <p>© ${new Date().getFullYear()} Freedom Baptist Mission. All rights reserved.</p>
            <p>This is an automated message. Please do not reply to this email.</p>
          </div>
        </body>
        </html>
      `;

      textContent = `New Partner Inquiry\n\n${messageText}\n\nPlease review this inquiry and respond as soon as possible.`;
    } else {
      // Generic email template
      htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #0055b8; color: white; padding: 20px; border-radius: 8px; text-align: center; }
            .content { padding: 20px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${subject}</h1>
          </div>
          <div class="content">
            <p>${data?.message || "Thank you for your support!"}</p>
          </div>
        </body>
        </html>
      `;

      textContent = `${subject}\n\n${data?.message || "Thank you for your support!"}`;
    }

    // Send email to all recipients
    const results = [];
    for (const recipient of emailRecipients) {
      try {
        const info = await transporter.sendMail({
          from: `"Freedom Baptist Mission" <${emailFrom}>`,
          to: recipient,
          subject: subject,
          text: textContent,
          html: htmlContent,
        });
        results.push({ recipient, success: true, messageId: info.messageId });
      } catch (error) {
        console.error(`Failed to send email to ${recipient}:`, error);
        results.push({ recipient, success: false, error });
      }
    }

    const successCount = results.filter(r => r.success).length;
    return NextResponse.json({
      success: true,
      sentCount: successCount,
      totalCount: emailRecipients.length,
      results,
    });
  } catch (error) {
    console.error("Error sending email:", error);
    return NextResponse.json(
      { error: "Failed to send email. Please try again." },
      { status: 500 }
    );
  }
}