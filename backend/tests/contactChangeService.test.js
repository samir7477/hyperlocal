import assert from "node:assert/strict";
import test from "node:test";
import OTPChallenge from "../models/OTPChallenge.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import User from "../models/User.js";
import { verifyContactChange } from "../services/contactChangeService.js";
import { hashOtp } from "../utils/otpSecurity.js";

process.env.JWT_SECRET = "otp-test-secret-that-is-never-used-outside-tests";
process.env.OTP_MAX_ATTEMPTS = "5";

const userId = "507f1f77bcf86cd799439011";

function installContactMocks(t, overrides = {}) {
  const originals = {
    findUser: User.findById,
    updateUser: User.findOneAndUpdate,
    findChallenge: OTPChallenge.findOne,
    updateChallenge: OTPChallenge.findOneAndUpdate,
    incrementAttempts: OTPChallenge.updateOne,
    deleteChallenge: OTPChallenge.deleteOne,
    deleteResetTokens: PasswordResetToken.deleteMany,
  };
  const user = { _id: userId, id: userId, accountStatus: "active", email: "old@example.com" };
  const challenge = {
    _id: "email-challenge",
    userId,
    channel: "email",
    purpose: "contact-change",
    otpHash: hashOtp(userId, "email", "123456"),
    pendingContact: "new@example.com",
    attempts: 0,
    expiresAt: new Date(Date.now() + 60_000),
    verifiedAt: null,
  };
  const state = { user, challenge, attempts: 0, resetTokensDeleted: false, challengeDeleted: false };

  User.findById = () => ({ select: async () => ({ ...user }) });
  User.findOneAndUpdate = () => ({ select: async () => ({ ...user, ...overrides.updatedUser }) });
  OTPChallenge.findOne = async () => ({ ...challenge });
  OTPChallenge.findOneAndUpdate = async (filter, update) => {
    if (challenge.attempts !== filter.attempts || challenge.otpHash !== filter.otpHash || challenge.verifiedAt) return null;
    Object.assign(challenge, update.$set);
    return { ...challenge };
  };
  OTPChallenge.updateOne = async () => {
    challenge.attempts += 1;
    state.attempts += 1;
    return { modifiedCount: 1 };
  };
  OTPChallenge.deleteOne = async () => {
    state.challengeDeleted = true;
    return { deletedCount: 1 };
  };
  PasswordResetToken.deleteMany = async () => {
    state.resetTokensDeleted = true;
    return { deletedCount: 1 };
  };

  t.after(() => {
    User.findById = originals.findUser;
    User.findOneAndUpdate = originals.updateUser;
    OTPChallenge.findOne = originals.findChallenge;
    OTPChallenge.findOneAndUpdate = originals.updateChallenge;
    OTPChallenge.updateOne = originals.incrementAttempts;
    OTPChallenge.deleteOne = originals.deleteChallenge;
    PasswordResetToken.deleteMany = originals.deleteResetTokens;
  });
  return state;
}

test("a valid contact-change OTP updates and verifies the new email", async (t) => {
  const state = installContactMocks(t, {
    updatedUser: {
      email: "new@example.com",
      emailVerified: true,
      phone: "+15551234567",
      phoneVerified: false,
    },
  });

  const updatedUser = await verifyContactChange(userId, "email", "123456");

  assert.equal(updatedUser.email, "new@example.com");
  assert.equal(updatedUser.emailVerified, true);
  assert.equal(state.resetTokensDeleted, true);
  assert.equal(state.challengeDeleted, true);
});

test("an incorrect contact-change OTP is rejected and counted", async (t) => {
  const state = installContactMocks(t);

  await assert.rejects(verifyContactChange(userId, "email", "654321"), { statusCode: 400 });
  assert.equal(state.attempts, 1);
  assert.equal(state.challengeDeleted, false);
  assert.equal(state.resetTokensDeleted, false);
});

test("an expired contact-change OTP cannot update contact details", async (t) => {
  const state = installContactMocks(t);
  state.challenge.expiresAt = new Date(Date.now() - 1);

  await assert.rejects(verifyContactChange(userId, "email", "123456"), { statusCode: 410 });
  assert.equal(state.challengeDeleted, false);
});
