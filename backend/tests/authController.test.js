import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import test from "node:test";
import { login, register, sendOtp } from "../controllers/authController.js";
import { verifyOtpToken, verifyToken } from "../middleware/auth.js";
import OTPChallenge from "../models/OTPChallenge.js";
import User from "../models/User.js";

process.env.JWT_SECRET = "otp-test-secret-that-is-never-used-outside-tests";

const userId = "507f1f77bcf86cd799439011";
const passwordHash = await bcrypt.hash("correct-horse-battery", 4);

async function callLogin(accountStatus, contact = " TEST@example.com ", field = "email") {
  const originalFindOne = User.findOne;
  let query;
  User.findOne = (filter) => {
    query = filter;
    return {
    select: async () => ({
      id: userId,
      name: "Test User",
      email: "test@example.com",
      accountStatus,
      passwordHash,
    }),
    };
  };
  try {
    let statusCode = 200;
    let payload;
    const res = {
      status(code) { statusCode = code; return this; },
      json(body) { payload = body; return this; },
    };
    await login({ body: { [field]: contact, password: "correct-horse-battery" } }, res);
    return { statusCode, payload, query };
  } finally {
    User.findOne = originalFindOne;
  }
}

test("pending and suspended accounts cannot receive access tokens", async () => {
  const pending = await callLogin("pending");
  assert.equal(pending.statusCode, 403);
  assert.equal(pending.payload.token, undefined);

  const suspended = await callLogin("suspended");
  assert.equal(suspended.statusCode, 403);
  assert.equal(suspended.payload.token, undefined);
});

test("legacy active accounts remain able to sign in", async () => {
  const active = await callLogin("active");
  assert.equal(active.statusCode, 200);
  assert.deepEqual(verifyToken(active.payload.token), { id: userId, sessionVersion: 0 });
});

test("login accepts either email or mobile while preserving the email field", async () => {
  const emailLogin = await callLogin("active", "person@example.com", "identifier");
  assert.deepEqual(emailLogin.query, { email: "person@example.com" });

  const phoneLogin = await callLogin("active", "+1 (555) 123-4567", "identifier");
  assert.deepEqual(phoneLogin.query, { phone: "+15551234567" });
});

async function installRegistrationMocks(t) {
  const providerEnvironment = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASS",
    "EMAIL_FROM",
    "MSG91_AUTH_KEY",
    "MSG91_TEMPLATE_ID",
  ].map((key) => [key, process.env[key]]);
  providerEnvironment.forEach(([key]) => { process.env[key] = ""; });
  t.after(() => providerEnvironment.forEach(([key, value]) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }));

  const originals = {
    findOne: User.findOne,
    findById: User.findById,
    create: User.create,
    update: User.updateOne,
    upsertChallenge: OTPChallenge.findOneAndUpdate,
    updateChallenge: OTPChallenge.updateOne,
    logError: console.error,
  };
  const created = [];
  const challenges = new Map();
  let pendingUser = null;
  User.findOne = () => ({ select: async () => null });
  User.findById = () => ({ select: async () => pendingUser });
  User.create = async (data) => {
    created.push(data);
    pendingUser = {
      _id: userId,
      id: userId,
      ...data,
    };
    return pendingUser;
  };
  User.updateOne = async (filter, update) => {
    if (!pendingUser || filter.accountStatus !== pendingUser.accountStatus) return { matchedCount: 0 };
    if (filter.verificationMethod === null && pendingUser.verificationMethod) return { matchedCount: 0 };
    if (filter.verificationMethod && filter.verificationMethod !== pendingUser.verificationMethod) return { matchedCount: 0 };
    Object.assign(pendingUser, update.$set);
    return { matchedCount: 1 };
  };
  OTPChallenge.findOneAndUpdate = async (filter, update) => {
    const channel = filter.channel;
    const challenge = {
      _id: `${channel}-challenge`,
      userId,
      channel,
      ...update.$set,
    };
    challenges.set(channel, challenge);
    return challenge;
  };
  OTPChallenge.updateOne = async (filter, update) => {
    const challenge = [...challenges.values()].find((entry) => entry._id === filter._id);
    if (!challenge || challenge.otpHash !== filter.otpHash || challenge.verifiedAt) {
      return { modifiedCount: 0 };
    }
    Object.assign(challenge, update.$set);
    return { modifiedCount: 1 };
  };
  console.error = () => {};
  t.after(() => {
    User.findOne = originals.findOne;
    User.findById = originals.findById;
    User.create = originals.create;
    User.updateOne = originals.update;
    OTPChallenge.findOneAndUpdate = originals.upsertChallenge;
    OTPChallenge.updateOne = originals.updateChallenge;
    console.error = originals.logError;
  });

  return { created, challenges, getUser: () => pendingUser };
}

function responseCapture() {
  let statusCode;
  let payload;
  return {
    res: {
    status(code) { statusCode = code; return this; },
    json(body) { payload = body; return this; },
    },
    get result() { return { statusCode, payload }; },
  };
}

async function registerWith(res, { email = "", phone = "" } = {}) {
  await register({
    body: {
      name: "Jamie Parker",
      email,
      phone,
      password: "correct-horse-battery",
      confirmPassword: "correct-horse-battery",
    },
  }, res);
}

test("email-only registration sends only email OTP", async (t) => {
  const state = await installRegistrationMocks(t);
  const response = responseCapture();
  await registerWith(response.res, { email: " Jamie@Example.com " });
  assert.equal(response.result.statusCode, 201);
  assert.equal(state.created[0].email, "jamie@example.com");
  assert.equal(state.created[0].phone, undefined);
  assert.equal(state.created[0].verificationMethod, "email");
  assert.deepEqual([...state.challenges.keys()], ["email"]);
  assert.equal(response.result.payload.delivery.channels[0].reason, "not_configured");
  assert.match(response.result.payload.delivery.channels[0].message, /Email verification is not configured/);
  assert.equal(state.challenges.get("email").otpHash, null);
  assert.ok(state.challenges.get("email").resendAfter.getTime() <= Date.now());
  assert.deepEqual(verifyOtpToken(response.result.payload.verificationToken), { id: userId });
});

test("mobile-only registration sends only SMS OTP", async (t) => {
  const state = await installRegistrationMocks(t);
  const response = responseCapture();
  await registerWith(response.res, { phone: "+1 (555) 123-4567" });
  assert.equal(response.result.statusCode, 201);
  assert.equal(state.created[0].email, undefined);
  assert.equal(state.created[0].phone, "+15551234567");
  assert.equal(state.created[0].verificationMethod, "phone");
  assert.deepEqual([...state.challenges.keys()], ["phone"]);
});

test("both contacts are provided but no OTP is sent until email is selected", async (t) => {
  const state = await installRegistrationMocks(t);
  const response = responseCapture();
  await registerWith(response.res, { email: "jamie@example.com", phone: "+15551234567" });
  assert.equal(state.created[0].verificationMethod, undefined);
  assert.deepEqual([...state.challenges.keys()], []);

  await assert.rejects(
    sendOtp({ user: { id: userId }, body: { channel: "email" } }, responseCapture().res),
    { statusCode: 503 }
  );
  assert.equal(state.getUser().verificationMethod, "email");
  assert.deepEqual([...state.challenges.keys()], ["email"]);
});

test("both contacts are provided but no OTP is sent until mobile is selected", async (t) => {
  const state = await installRegistrationMocks(t);
  const response = responseCapture();
  await registerWith(response.res, { email: "jamie@example.com", phone: "+15551234567" });
  assert.deepEqual([...state.challenges.keys()], []);

  await assert.rejects(
    sendOtp({ user: { id: userId }, body: { channel: "phone" } }, responseCapture().res),
    { statusCode: 503 }
  );
  assert.equal(state.getUser().verificationMethod, "phone");
  assert.deepEqual([...state.challenges.keys()], ["phone"]);
});

test("registration rejects missing contacts and duplicate accounts", async (t) => {
  const state = await installRegistrationMocks(t);
  const noContact = responseCapture();
  await registerWith(noContact.res);
  assert.equal(noContact.result.statusCode, 400);
  assert.equal(state.created.length, 0);

  const originalFindOne = User.findOne;
  User.findOne = () => ({
    select: async () => ({
      _id: userId,
      id: userId,
      email: "jamie@example.com",
      phone: undefined,
      accountStatus: "active",
      passwordHash,
    }),
  });
  t.after(() => { User.findOne = originalFindOne; });
  const duplicate = responseCapture();
  await registerWith(duplicate.res, { email: "jamie@example.com" });
  assert.equal(duplicate.result.statusCode, 409);
});
