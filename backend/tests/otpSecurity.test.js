import assert from "node:assert/strict";
import test from "node:test";
import {
  canActivateAccount,
  compareOtpHash,
  evaluateOtpChallenge,
  generateOtp,
  hashOtp,
  isValidEmail,
  normalizeEmail,
  normalizePhone,
} from "../utils/otpSecurity.js";

process.env.JWT_SECRET = "otp-test-secret-that-is-never-used-outside-tests";

const userId = "507f1f77bcf86cd799439011";
const now = new Date("2025-01-01T00:00:00.000Z");

test("OTP generation returns a six-digit decimal code", () => {
  assert.match(generateOtp(), /^\d{6}$/);
});

test("OTP hashes are channel-bound and compared safely", () => {
  const hash = hashOtp(userId, "email", "123456");
  assert.equal(compareOtpHash(hash, userId, "email", "123456"), true);
  assert.equal(compareOtpHash(hash, userId, "phone", "123456"), false);
  assert.equal(compareOtpHash(hash, userId, "email", "123455"), false);
  assert.equal(compareOtpHash(hash, userId, "email", "invalid"), false);
});

test("OTP challenge evaluation enforces expiry, attempt limit, and one-time use", () => {
  const otpHash = hashOtp(userId, "email", "123456");
  const challenge = {
    userId,
    channel: "email",
    otpHash,
    attempts: 0,
    expiresAt: new Date(now.getTime() + 60_000),
    verifiedAt: null,
  };
  assert.deepEqual(evaluateOtpChallenge(challenge, userId, "email", "123456", now, 5), { status: "valid" });
  assert.deepEqual(evaluateOtpChallenge(
    { ...challenge, expiresAt: now },
    userId,
    "email",
    "123456",
    now,
    5
  ), { status: "expired" });
  assert.deepEqual(evaluateOtpChallenge(
    { ...challenge, attempts: 5 },
    userId,
    "email",
    "123456",
    now,
    5
  ), { status: "exhausted" });
  assert.deepEqual(evaluateOtpChallenge(
    { ...challenge, verifiedAt: now, otpHash: null },
    userId,
    "email",
    "123456",
    now,
    5
  ), { status: "used" });
});

test("email and phone normalization validates international registration details", () => {
  assert.equal(normalizeEmail("  Person@Example.com "), "person@example.com");
  assert.equal(isValidEmail("person@example.com"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(normalizePhone("+1 (555) 123-4567"), "+15551234567");
  assert.equal(normalizePhone("5551234567"), "");
});

test("account activation requires one verified contact on the selected channel", () => {
  assert.equal(canActivateAccount("email", true, false), true);
  assert.equal(canActivateAccount("email", false, true), false);
  assert.equal(canActivateAccount("phone", false, true), true);
  assert.equal(canActivateAccount("phone", true, false), false);
  assert.equal(canActivateAccount(null, true, false), true);
});
