import assert from "node:assert/strict";
import test from "node:test";
import OTPChallenge from "../models/OTPChallenge.js";
import User from "../models/User.js";
import { verifyOtp } from "../services/otpService.js";
import { hashOtp } from "../utils/otpSecurity.js";

process.env.JWT_SECRET = "otp-test-secret-that-is-never-used-outside-tests";
process.env.OTP_MAX_ATTEMPTS = "5";

const userId = "507f1f77bcf86cd799439011";

function installOtpMocks(t, initialAttempts = 0, verificationMethod = "email") {
  const originals = {
    findUser: User.findById,
    updateUser: User.updateOne,
    findChallenge: OTPChallenge.findOne,
    updateChallenge: OTPChallenge.findOneAndUpdate,
    incrementAttempts: OTPChallenge.updateOne,
    listChallenges: OTPChallenge.find,
  };
  const user = {
    _id: userId,
    email: "person@example.com",
    phone: "+15551234567",
    emailVerified: false,
    phoneVerified: false,
    verificationMethod,
    accountStatus: "pending",
  };
  const challenges = new Map(["email", "phone"].map((channel) => [channel, {
    _id: `${channel}-challenge`,
    userId,
    channel,
    purpose: "signup",
    otpHash: hashOtp(userId, channel, "123456"),
    attempts: initialAttempts,
    expiresAt: new Date(Date.now() + 60_000),
    resendAfter: new Date(Date.now() + 60_000),
    verifiedAt: null,
  }]));

  User.findById = () => ({ select: async () => ({ ...user }) });
  User.updateOne = async (filter, update) => {
    if (filter.accountStatus !== user.accountStatus) return { matchedCount: 0 };
    if (filter.verificationMethod && filter.verificationMethod !== user.verificationMethod) return { matchedCount: 0 };
    if (filter.emailVerified === true && !user.emailVerified) return { matchedCount: 0 };
    if (filter.phoneVerified === true && !user.phoneVerified) return { matchedCount: 0 };
    Object.assign(user, update.$set);
    return { matchedCount: 1 };
  };
  OTPChallenge.findOne = async (filter) => {
    const challenge = challenges.get(filter.channel);
    return challenge ? { ...challenge } : null;
  };
  OTPChallenge.findOneAndUpdate = async (filter, update) => {
    const challenge = [...challenges.values()].find((entry) => entry._id === filter._id);
    if (!challenge || challenge.attempts !== filter.attempts || challenge.otpHash !== filter.otpHash || challenge.verifiedAt) {
      return null;
    }
    Object.assign(challenge, update.$set);
    return challenge;
  };
  OTPChallenge.updateOne = async (filter, update) => {
    const challenge = [...challenges.values()].find((entry) => entry._id === filter._id);
    if (!challenge || challenge.attempts !== filter.attempts || challenge.otpHash !== filter.otpHash || challenge.verifiedAt) {
      return { modifiedCount: 0 };
    }
    challenge.attempts += update.$inc.attempts;
    return { modifiedCount: 1 };
  };
  OTPChallenge.find = () => ({
    select: () => ({ lean: async () => [...challenges.values()] }),
  });

  t.after(() => {
    User.findById = originals.findUser;
    User.updateOne = originals.updateUser;
    OTPChallenge.findOne = originals.findChallenge;
    OTPChallenge.findOneAndUpdate = originals.updateChallenge;
    OTPChallenge.updateOne = originals.incrementAttempts;
    OTPChallenge.find = originals.listChallenges;
  });
  return { user, challenges };
}

test("email-only verification activates without verifying mobile", async (t) => {
  const { user } = installOtpMocks(t);
  const emailStatus = await verifyOtp(userId, "email", "123456");
  assert.equal(emailStatus.emailVerified, true);
  assert.equal(emailStatus.phoneVerified, false);
  assert.equal(emailStatus.accountStatus, "active");
  assert.equal(emailStatus.complete, true);
  assert.equal(user.verificationMethod, "email");
});

test("mobile-only verification activates without verifying email", async (t) => {
  const { user } = installOtpMocks(t, 0, "phone");
  const phoneStatus = await verifyOtp(userId, "phone", "123456");
  assert.equal(phoneStatus.emailVerified, false);
  assert.equal(phoneStatus.phoneVerified, true);
  assert.equal(phoneStatus.accountStatus, "active");
  assert.equal(phoneStatus.complete, true);
  assert.equal(user.verificationMethod, "phone");
});

test("a non-selected contact channel cannot verify the account", async (t) => {
  installOtpMocks(t, 0, "email");
  await assert.rejects(verifyOtp(userId, "phone", "123456"), { statusCode: 400 });
});

test("incorrect codes count toward the five-attempt limit without verifying the channel", async (t) => {
  const { user, challenges } = installOtpMocks(t);
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    const error = await verifyOtp(userId, "email", "654321").catch((result) => result);
    assert.equal(error.statusCode, attempt === 5 ? 429 : 400, `wrong-code attempt ${attempt}`);
  }
  assert.equal(challenges.get("email").attempts, 5);
  assert.equal(user.emailVerified, false);
  await assert.rejects(verifyOtp(userId, "email", "123456"), { statusCode: 429 });
});

test("expired codes cannot verify an account", async (t) => {
  const { challenges } = installOtpMocks(t);
  challenges.get("email").expiresAt = new Date(Date.now() - 1);
  await assert.rejects(verifyOtp(userId, "email", "123456"), { statusCode: 410 });
});

test("a reused code cannot verify an account", async (t) => {
  const { challenges } = installOtpMocks(t, 0, "phone");
  challenges.get("phone").verifiedAt = new Date();
  challenges.get("phone").otpHash = null;
  await assert.rejects(verifyOtp(userId, "phone", "123456"), { statusCode: 409 });
});
