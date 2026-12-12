import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import test from "node:test";
import { forgotPassword, resetPassword } from "../controllers/authController.js";
import { buildPasswordResetEmail } from "../services/emailService.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import User from "../models/User.js";

const userId = "507f1f77bcf86cd799439011";

function responseCapture() {
  let statusCode = 200;
  let payload;
  return {
    res: {
      status(code) { statusCode = code; return this; },
      json(body) { payload = body; return this; },
    },
    get result() { return { statusCode, payload }; },
  };
}

test("forgot password normalizes email, stores only a token hash, and hides account existence", async (t) => {
  const originals = {
    findOne: User.findOne,
    findOneAndUpdate: PasswordResetToken.findOneAndUpdate,
    logError: console.error,
    smtp: ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM"]
      .map((key) => [key, process.env[key]]),
  };
  t.after(() => {
    User.findOne = originals.findOne;
    PasswordResetToken.findOneAndUpdate = originals.findOneAndUpdate;
    console.error = originals.logError;
    originals.smtp.forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  });
  ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM"].forEach((key) => {
    process.env[key] = "";
  });
  console.error = () => {};

  let userQuery;
  let tokenUpdate;
  User.findOne = (query) => {
    userQuery = query;
    return { select: async () => ({ _id: userId, email: "person@example.com", name: "Neighbor" }) };
  };
  PasswordResetToken.findOneAndUpdate = async (...args) => { tokenUpdate = args; };

  const existing = responseCapture();
  await forgotPassword({ body: { email: " Person@Example.com " } }, existing.res);
  assert.equal(existing.result.statusCode, 202);
  assert.deepEqual(existing.result.payload, {
    message: "If an active account with that email exists, password reset instructions will be sent.",
  });
  assert.deepEqual(userQuery, {
    email: "person@example.com",
    emailVerified: true,
    accountStatus: "active",
  });
  assert.deepEqual(tokenUpdate[0], { userId });
  assert.match(tokenUpdate[1].$set.tokenHash, /^[a-f0-9]{64}$/);
  assert.equal(tokenUpdate[1].$set.tokenHash.length, 64);
  assert.ok(tokenUpdate[1].$set.expiresAt.getTime() > Date.now());
  assert.deepEqual(tokenUpdate[2], { upsert: true, setDefaultsOnInsert: true });

  User.findOne = () => ({ select: async () => null });
  const missing = responseCapture();
  await forgotPassword({ body: { email: "nobody@example.com" } }, missing.res);
  assert.deepEqual(missing.result, existing.result);
});

test("reset password consumes a valid token, hashes the password, and increments the session version", async (t) => {
  const originals = {
    findOneAndDelete: PasswordResetToken.findOneAndDelete,
    deleteMany: PasswordResetToken.deleteMany,
    updateOne: User.updateOne,
  };
  t.after(() => {
    PasswordResetToken.findOneAndDelete = originals.findOneAndDelete;
    PasswordResetToken.deleteMany = originals.deleteMany;
    User.updateOne = originals.updateOne;
  });

  const rawToken = "a".repeat(64);
  const expectedHash = createHash("sha256").update(rawToken).digest("hex");
  let tokenFilter;
  let passwordUpdate;
  let invalidatedTokens;
  PasswordResetToken.findOneAndDelete = async (filter) => {
    tokenFilter = filter;
    return { userId };
  };
  PasswordResetToken.deleteMany = async (filter) => { invalidatedTokens = filter; };
  User.updateOne = async (...args) => {
    passwordUpdate = args;
    return { matchedCount: 1 };
  };

  const response = responseCapture();
  await resetPassword(
    { body: { token: rawToken, password: "new-correct-password" }, app: { get: () => undefined } },
    response.res
  );

  assert.equal(response.result.statusCode, 200);
  assert.equal(tokenFilter.tokenHash, expectedHash);
  assert.ok(tokenFilter.expiresAt.$gt instanceof Date);
  assert.deepEqual(passwordUpdate[0], { _id: userId, accountStatus: "active" });
  assert.equal(await bcrypt.compare("new-correct-password", passwordUpdate[1].$set.passwordHash), true);
  assert.deepEqual(passwordUpdate[1].$inc, { sessionVersion: 1 });
  assert.deepEqual(invalidatedTokens, { userId });

  PasswordResetToken.findOneAndDelete = async () => null;
  const replay = responseCapture();
  await resetPassword(
    { body: { token: rawToken, password: "new-correct-password" }, app: { get: () => undefined } },
    replay.res
  );
  assert.equal(replay.result.statusCode, 410);
});

test("expired reset tokens are rejected without changing the password", async (t) => {
  const originalFindOneAndDelete = PasswordResetToken.findOneAndDelete;
  const originalUpdateOne = User.updateOne;
  let tokenFilter;
  const expiredAt = new Date(Date.now() - 1000);
  PasswordResetToken.findOneAndDelete = async (filter) => {
    tokenFilter = filter;
    return expiredAt > filter.expiresAt.$gt ? { userId } : null;
  };
  User.updateOne = async () => {
    throw new Error("An expired reset token must not update a user.");
  };
  t.after(() => {
    PasswordResetToken.findOneAndDelete = originalFindOneAndDelete;
    User.updateOne = originalUpdateOne;
  });

  const response = responseCapture();
  await resetPassword(
    { body: { token: "b".repeat(64), password: "new-correct-password" }, app: { get: () => undefined } },
    response.res
  );
  assert.equal(response.result.statusCode, 410);
  assert.ok(tokenFilter.expiresAt.$gt instanceof Date);
  assert.ok(tokenFilter.expiresAt.$gt > expiredAt);
});

test("reset email escapes the recipient name and keeps the reset link clickable", () => {
  const message = buildPasswordResetEmail(
    "<Neighbor>",
    "https://example.test/reset-password?token=abc&source=email"
  );
  assert.match(message.html, /&lt;Neighbor&gt;/);
  assert.match(message.html, /href="https:\/\/example\.test\/reset-password\?token=abc&amp;source=email"/);
  assert.match(message.text, /expires in 15 minutes/);
});
