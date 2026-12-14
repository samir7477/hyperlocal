import nodemailer from "nodemailer";

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;",
  })[character]);
}

export function buildVerificationEmail(name, otp, expiryMinutes = 5) {
  const greeting = escapeHtml(name);
  return {
    subject: "Verify your Hyper Local email",
    text: `Hi ${name},\n\nYour Hyper Local email verification code is ${otp}. It expires in ${expiryMinutes} minutes. If you did not request this code, you can ignore this email.\n\nNever share this code with anyone.`,
    html: `<!doctype html>
<html lang="en">
  <head><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta charset="utf-8"><title>Verify your email</title></head>
  <body style="margin:0;background:#f3f7fc;font-family:Arial,Helvetica,sans-serif;color:#203653">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f7fc;padding:28px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border:1px solid #e6ecf4;border-radius:14px;overflow:hidden">
          <tr><td style="padding:25px 28px;background:#f2f7ff;border-bottom:1px solid #e5edf8">
            <div style="font-size:21px;font-weight:800;letter-spacing:-1px;color:#1d3760">Hyper <span style="color:#3978e8">Local</span></div>
            <div style="margin-top:5px;font-size:12px;color:#77869b">Good neighbors help things find their way home.</div>
          </td></tr>
          <tr><td style="padding:28px">
            <h1 style="margin:0 0 12px;font-size:22px;letter-spacing:-.5px">Verify your email</h1>
            <p style="margin:0 0 20px;color:#667790;font-size:14px;line-height:1.6">Hi ${greeting}, enter this code in Hyper Local to verify your email address.</p>
            <div style="padding:18px;border:1px solid #dfeaf9;border-radius:10px;background:#f8faff;text-align:center;color:#2865d2;font-size:32px;font-weight:800;letter-spacing:8px">${otp}</div>
            <p style="margin:17px 0;color:#7a899d;font-size:12px;line-height:1.6">This code expires in <strong>${expiryMinutes} minutes</strong>. You can request a new code if it expires.</p>
            <p style="margin:0;padding-top:16px;border-top:1px solid #edf0f5;color:#8a94a3;font-size:11px;line-height:1.6">For your security, never share this code. If you did not request it, ignore this email; your account activates only after the selected contact method is verified.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`,
  };
}

export function buildPasswordResetEmail(name, resetUrl, expiryMinutes = 15) {
  const greeting = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);
  return {
    subject: "Reset your Hyper Local password",
    text: `Hi ${name},\n\nUse this link to reset your Hyper Local password. It expires in ${expiryMinutes} minutes and can only be used once:\n${resetUrl}\n\nIf you did not request a password reset, you can ignore this email.`,
    html: `<!doctype html>
<html lang="en">
  <head><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta charset="utf-8"><title>Reset your password</title></head>
  <body style="margin:0;background:#f3f7fc;font-family:Arial,Helvetica,sans-serif;color:#203653">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f7fc;padding:28px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border:1px solid #e6ecf4;border-radius:14px;overflow:hidden">
          <tr><td style="padding:25px 28px;background:#f2f7ff;border-bottom:1px solid #e5edf8">
            <div style="font-size:21px;font-weight:800;letter-spacing:-1px;color:#1d3760">Hyper <span style="color:#3978e8">Local</span></div>
            <div style="margin-top:5px;font-size:12px;color:#77869b">Good neighbors help things find their way home.</div>
          </td></tr>
          <tr><td style="padding:28px">
            <h1 style="margin:0 0 12px;font-size:22px;letter-spacing:-.5px">Reset your password</h1>
            <p style="margin:0 0 20px;color:#667790;font-size:14px;line-height:1.6">Hi ${greeting}, use the button below to choose a new password.</p>
            <p style="margin:0 0 20px"><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#3978e8;color:#fff;font-size:14px;font-weight:700;text-decoration:none">Reset password</a></p>
            <p style="margin:0;color:#7a899d;font-size:12px;line-height:1.6">This link expires in <strong>${expiryMinutes} minutes</strong> and can only be used once. If you did not request it, ignore this email.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`,
  };
}

export function buildContactChangeEmail(name, otp, expiryMinutes = 5) {
  const greeting = escapeHtml(name);
  return {
    subject: "Verify your new Hyper Local contact",
    text: `Hi ${name},\n\nYour Hyper Local contact change verification code is ${otp}. It expires in ${expiryMinutes} minutes. If you did not request this change, you can ignore this email.`,
    html: `<!doctype html>
<html lang="en">
  <head><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta charset="utf-8"><title>Verify contact change</title></head>
  <body style="margin:0;background:#f3f7fc;font-family:Arial,Helvetica,sans-serif;color:#203653">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f7fc;padding:28px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#fff;border:1px solid #e6ecf4;border-radius:14px;overflow:hidden">
          <tr><td style="padding:25px 28px;background:#f2f7ff;border-bottom:1px solid #e5edf8">
            <div style="font-size:21px;font-weight:800;letter-spacing:-1px;color:#1d3760">Hyper <span style="color:#3978e8">Local</span></div>
          </td></tr>
          <tr><td style="padding:28px">
            <h1 style="margin:0 0 12px;font-size:22px;letter-spacing:-.5px">Verify your new contact</h1>
            <p style="margin:0 0 20px;color:#667790;font-size:14px;line-height:1.6">Hi ${greeting}, enter this code to update your Hyper Local account contact.</p>
            <div style="padding:18px;border:1px solid #dfeaf9;border-radius:10px;background:#f8faff;text-align:center;color:#2865d2;font-size:32px;font-weight:800;letter-spacing:8px">${otp}</div>
            <p style="margin:17px 0;color:#7a899d;font-size:12px;line-height:1.6">This code expires in <strong>${expiryMinutes} minutes</strong>. If you did not request this change, ignore this email.</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`,
  };
}

export async function sendVerificationEmail(email, name, otp, expiryMinutes = 5) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env;
  const port = Number(SMTP_PORT);
  if (!SMTP_HOST || !Number.isInteger(port) || port < 1 || !SMTP_USER || !SMTP_PASS || !EMAIL_FROM) {
    const error = new Error("Email verification is not configured.");
    error.code = "OTP_PROVIDER_NOT_CONFIGURED";
    throw error;
  }

  const message = buildVerificationEmail(name, otp, expiryMinutes);
  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    await transporter.sendMail({ from: EMAIL_FROM, to: email, ...message });
  } catch {
    const error = new Error("Email verification delivery failed.");
    error.code = "OTP_PROVIDER_DELIVERY_FAILED";
    throw error;
  }
}

export async function sendPasswordResetEmail(email, name, token, expiryMinutes = 15) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env;
  const port = Number(SMTP_PORT);
  if (!SMTP_HOST || !Number.isInteger(port) || port < 1 || !SMTP_USER || !SMTP_PASS || !EMAIL_FROM) {
    const error = new Error("Password recovery email is not configured.");
    error.code = "PASSWORD_RESET_PROVIDER_NOT_CONFIGURED";
    throw error;
  }

  const frontendOrigin = (process.env.FRONTEND_URL || "http://localhost:3000").split(",")[0].trim();
  const resetUrl = new URL("/reset-password", frontendOrigin);
  resetUrl.searchParams.set("token", token);
  const message = buildPasswordResetEmail(name, resetUrl.toString(), expiryMinutes);
  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    await transporter.sendMail({ from: EMAIL_FROM, to: email, ...message });
  } catch {
    const error = new Error("Password recovery email delivery failed.");
    error.code = "PASSWORD_RESET_PROVIDER_DELIVERY_FAILED";
    throw error;
  }
}

export async function sendContactChangeEmail(email, name, otp, expiryMinutes = 5) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_FROM } = process.env;
  const port = Number(SMTP_PORT);
  if (!SMTP_HOST || !Number.isInteger(port) || port < 1 || !SMTP_USER || !SMTP_PASS || !EMAIL_FROM) {
    const error = new Error("Email verification is not configured.");
    error.code = "OTP_PROVIDER_NOT_CONFIGURED";
    throw error;
  }

  const message = buildContactChangeEmail(name, otp, expiryMinutes);
  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
    await transporter.sendMail({ from: EMAIL_FROM, to: email, ...message });
  } catch {
    const error = new Error("Email verification delivery failed.");
    error.code = "OTP_PROVIDER_DELIVERY_FAILED";
    throw error;
  }
}
