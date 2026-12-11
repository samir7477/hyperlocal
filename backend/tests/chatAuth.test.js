import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import test from "node:test";
import { verifyToken } from "../middleware/auth.js";

const testSecret = "chat-test-secret-that-is-never-used-outside-tests";
process.env.JWT_SECRET = testSecret;

test("socket token verification accepts the existing JWT subject format", () => {
  const token = jwt.sign({ sub: "507f1f77bcf86cd799439011" }, testSecret);
  assert.deepEqual(verifyToken(token), { id: "507f1f77bcf86cd799439011" });
});

test("socket token verification rejects invalid tokens", () => {
  assert.throws(() => verifyToken("not-a-token"), /Invalid authentication token/);
});
