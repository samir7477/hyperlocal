import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

function positiveInteger(name, fallback) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive whole number.`);
  }
  return parsed;
}

export function getOtpSettings() {
  return {
    expiryMinutes: positiveInteger("OTP_EXPIRY_MINUTES", 5),
    resendSeconds: positiveInteger("OTP_RESEND_SECONDS", 60),
    maxAttempts: positiveInteger("OTP_MAX_ATTEMPTS", 5),
  };
}

export function generateOtp() {
  return randomInt(100000, 1000000).toString();
}

export function hashOtp(userId, channel, otp) {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be configured before generating OTP challenges.");
  }
  return createHmac("sha256", secret)
    .update(`${userId}:${channel}:${otp}`)
    .digest("hex");
}

export function compareOtpHash(storedHash, userId, channel, otp) {
  if (typeof otp !== "string" || !/^\d{6}$/.test(otp) || typeof storedHash !== "string") return false;
  const expected = Buffer.from(storedHash, "hex");
  const actual = Buffer.from(hashOtp(userId, channel, otp), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function normalizePhone(value) {
  if (typeof value !== "string") return "";
  const normalized = value.trim().replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{7,14}$/.test(normalized) ? normalized : "";
}

export function isValidEmail(value) {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function evaluateOtpChallenge(challenge, userId, channel, otp, now, maxAttempts) {
  if (!challenge || challenge.userId.toString() !== userId.toString() || challenge.channel !== channel) {
    return { status: "unavailable" };
  }
  if (challenge.verifiedAt) return { status: "used" };
  if (new Date(challenge.expiresAt).getTime() <= now.getTime()) return { status: "expired" };
  if (challenge.attempts >= maxAttempts) return { status: "exhausted" };
  return compareOtpHash(challenge.otpHash, userId, channel, otp)
    ? { status: "valid" }
    : { status: "invalid" };
}

export function canActivateAccount(verificationMethod, emailVerified, phoneVerified) {
  if (verificationMethod === "email") return emailVerified === true;
  if (verificationMethod === "phone") return phoneVerified === true;
  return emailVerified === true || phoneVerified === true;
}

export function maskEmail(email) {
  if (typeof email !== "string" || !email) return "";
  const [name, domain] = email.split("@");
  if (!domain) return "";
  return `${name.slice(0, 1)}${"*".repeat(Math.max(1, Math.min(name.length - 1, 8)))}@${domain}`;
}

export function maskPhone(phone) {
  return phone ? `${"*".repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}` : "";
}
