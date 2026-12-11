import assert from "node:assert/strict";
import test from "node:test";
import {
  isValidChatImage,
  parseMessagePageSize,
  sanitizeMessageText,
} from "../utils/chatValidation.js";
import { ensureConversationCanSend } from "../services/chatService.js";
import UserBlock from "../models/UserBlock.js";

test("message text is normalized, stripped of controls, and trimmed", () => {
  assert.equal(sanitizeMessageText("  Hello\u0000\nneighbor  "), "Hello\nneighbor");
});

test("chat attachment validation checks image signatures and byte limits", () => {
  const jpeg = { mimetype: "image/jpeg", buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]) };
  const png = {
    mimetype: "image/png",
    buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]),
  };
  assert.equal(isValidChatImage(jpeg), true);
  assert.equal(isValidChatImage(png), true);
  assert.equal(isValidChatImage({ ...jpeg, mimetype: "image/png" }), false);
  assert.equal(isValidChatImage({ ...jpeg, buffer: Buffer.alloc(5 * 1024 * 1024 + 1) }), false);
});

test("message page size is bounded and invalid values use the default", () => {
  assert.equal(parseMessagePageSize("100"), 50);
  assert.equal(parseMessagePageSize("0"), 1);
  assert.equal(parseMessagePageSize("invalid"), 30);
});

test("nonparticipants cannot send messages in a conversation", async () => {
  const conversation = {
    participants: ["507f1f77bcf86cd799439011", "507f1f77bcf86cd799439012"],
  };
  await assert.rejects(
    ensureConversationCanSend(conversation, "507f1f77bcf86cd799439013"),
    { statusCode: 404 }
  );
});

test("either-direction user blocks prevent conversation messages", async (t) => {
  const originalExists = UserBlock.exists;
  UserBlock.exists = async () => ({ _id: "blocked" });
  t.after(() => { UserBlock.exists = originalExists; });
  const conversation = {
    participants: ["507f1f77bcf86cd799439011", "507f1f77bcf86cd799439012"],
  };
  await assert.rejects(
    ensureConversationCanSend(conversation, "507f1f77bcf86cd799439012"),
    { statusCode: 403 }
  );
});
