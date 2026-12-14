import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import test from "node:test";
import { changePassword } from "../controllers/authController.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import User from "../models/User.js";
import { verifyToken } from "../middleware/auth.js";

process.env.JWT_SECRET = "password-change-test-secret-that-is-long-enough";

const userId = "507f1f77bcf86cd799439011";

async function callChangePassword(t, currentPassword) {
  const originals = {
    findUser: User.findById,
    updateUser: User.findOneAndUpdate,
    deleteTokens: PasswordResetToken.deleteMany,
  };
  const passwordHash = await bcrypt.hash("correct-password", 4);
  let update;
  let tokensDeleted = false;
  User.findById = () => ({
    select: async () => ({ _id: userId, id: userId, name: "Test User", email: "test@example.com", passwordHash, sessionVersion: 0 }),
  });
  User.findOneAndUpdate = (filter, changes) => {
    update = { filter, changes };
    return {
      select: async () => ({ id: userId, name: "Test User", email: "test@example.com", sessionVersion: 1 }),
    };
  };
  PasswordResetToken.deleteMany = async () => {
    tokensDeleted = true;
    return { deletedCount: 1 };
  };
  t.after(() => {
    User.findById = originals.findUser;
    User.findOneAndUpdate = originals.updateUser;
    PasswordResetToken.deleteMany = originals.deleteTokens;
  });

  let statusCode = 200;
  let payload;
  const res = {
    status(code) { statusCode = code; return this; },
    json(body) { payload = body; return this; },
  };
  const req = {
    user: { id: userId },
    body: { currentPassword, newPassword: "a-different-password" },
    app: { get: () => ({ in: () => ({ disconnectSockets() {} }) }) },
  };
  await changePassword(req, res);
  return { statusCode, payload, update, tokensDeleted };
}

test("changing password verifies current credentials and rotates all existing sessions", async (t) => {
  const result = await callChangePassword(t, "correct-password");

  assert.equal(result.statusCode, 200);
  assert.deepEqual(verifyToken(result.payload.token), { id: userId, sessionVersion: 1 });
  assert.equal(result.update.changes.$inc.sessionVersion, 1);
  assert.equal(await bcrypt.compare("a-different-password", result.update.changes.$set.passwordHash), true);
  assert.equal(result.tokensDeleted, true);
});

test("incorrect current password does not change the account", async (t) => {
  const result = await callChangePassword(t, "wrong-password");

  assert.equal(result.statusCode, 400);
  assert.equal(result.payload.message, "Your current password is incorrect.");
  assert.equal(result.update, undefined);
  assert.equal(result.tokensDeleted, false);
});
