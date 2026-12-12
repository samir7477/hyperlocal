import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createApp } from "../server.js";

let server;
let origin;

before(async () => {
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (!server) return;
  await new Promise((resolve) => server.close(resolve));
});

test("conversation and message APIs require an authenticated user", async () => {
  const responses = await Promise.all([
    fetch(`${origin}/api/chat/conversations`),
    fetch(`${origin}/api/chat/conversations/507f1f77bcf86cd799439011/messages`),
    fetch(`${origin}/api/chat/conversations`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: "507f1f77bcf86cd799439011" }),
    }),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [401, 401, 401]);
  const payload = await responses[0].json();
  assert.equal(payload.message, "Please sign in to continue.");
});

test("user profile and report ownership APIs require an authenticated user", async () => {
  const responses = await Promise.all([
    fetch(`${origin}/api/auth/me`),
    fetch(`${origin}/api/reports/mine`),
    fetch(`${origin}/api/reports/507f1f77bcf86cd799439011`, { method: "DELETE" }),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [401, 401, 401]);
});

test("OTP verification APIs require a verification-scoped token", async () => {
  const responses = await Promise.all([
    fetch(`${origin}/api/auth/send-otp`, { method: "POST" }),
    fetch(`${origin}/api/auth/resend-otp`, { method: "POST" }),
    fetch(`${origin}/api/auth/verify-otp`, { method: "POST" }),
    fetch(`${origin}/api/auth/verification-status`),
  ]);
  assert.deepEqual(responses.map((response) => response.status), [401, 401, 401, 401]);
});
