import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import test from "node:test";
import { requireAuth, verifyOtpToken, verifyToken } from "../middleware/auth.js";
import User from "../models/User.js";

const testSecret = "chat-test-secret-that-is-never-used-outside-tests";
process.env.JWT_SECRET = testSecret;

test("socket token verification accepts the existing JWT subject format", () => {
  const token = jwt.sign({ sub: "507f1f77bcf86cd799439011" }, testSecret);
  assert.deepEqual(verifyToken(token), { id: "507f1f77bcf86cd799439011", sessionVersion: 0 });
});

test("socket token verification rejects invalid tokens", () => {
  assert.throws(() => verifyToken("not-a-token"), /Invalid authentication token/);
});

test("OTP verification tokens cannot be used as access tokens", () => {
  const token = jwt.sign(
    { sub: "507f1f77bcf86cd799439011", tokenUse: "otp-verification" },
    testSecret
  );
  assert.throws(() => verifyToken(token), /Invalid authentication token/);
  assert.deepEqual(verifyOtpToken(token), { id: "507f1f77bcf86cd799439011" });
});

test("pending accounts are denied access to protected routes", async (t) => {
  const originalFindById = User.findById;
  User.findById = () => ({ select: async () => ({ accountStatus: "pending", sessionVersion: 0 }) });
  t.after(() => { User.findById = originalFindById; });

  const token = jwt.sign({ sub: "507f1f77bcf86cd799439011" }, testSecret);
  const req = { get: () => `Bearer ${token}` };
  let statusCode;
  let payload;
  let calledNext = false;
  const res = {
    status(code) { statusCode = code; return this; },
    json(body) { payload = body; return this; },
  };
  await requireAuth(req, res, () => { calledNext = true; });
  assert.equal(statusCode, 403);
  assert.equal(payload.message, "Verify your selected contact method before continuing.");
  assert.equal(calledNext, false);
});

test("password changes invalidate previously issued access tokens", async (t) => {
  const originalFindById = User.findById;
  User.findById = () => ({ select: async () => ({ accountStatus: "active", sessionVersion: 1 }) });
  t.after(() => { User.findById = originalFindById; });

  const token = jwt.sign({ sub: "507f1f77bcf86cd799439011", sessionVersion: 0 }, testSecret);
  const req = { get: () => `Bearer ${token}` };
  let statusCode;
  let payload;
  let calledNext = false;
  const res = {
    status(code) { statusCode = code; return this; },
    json(body) { payload = body; return this; },
  };
  await requireAuth(req, res, () => { calledNext = true; });
  assert.equal(statusCode, 401);
  assert.match(payload.message, /session has expired/);
  assert.equal(calledNext, false);
});
