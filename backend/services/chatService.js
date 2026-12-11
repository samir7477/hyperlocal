import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import UserBlock from "../models/UserBlock.js";
import { removeChatAttachment, saveChatAttachment } from "../utils/chatAttachments.js";
import {
  isValidChatImage,
  maximumAttachmentsPerMessage,
  maximumMessageLength,
  sanitizeMessageText,
} from "../utils/chatValidation.js";

function chatError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function getConversationForUser(conversationId, userId) {
  if (!mongoose.isValidObjectId(conversationId)) {
    throw chatError("Invalid conversation ID.", 400);
  }
  const user = await User.findById(userId).select("accountStatus");
  if (!user || user.accountStatus !== "active") {
    throw chatError("This account cannot access chat.", 403);
  }
  const conversation = await Conversation.findById(conversationId);
  if (!conversation || !conversation.participants.some((id) => id.toString() === userId.toString())) {
    throw chatError("Conversation not found.", 404);
  }
  return conversation;
}

export async function ensureConversationCanSend(conversation, userId) {
  if (!conversation.participants.some((id) => id.toString() === userId.toString())) {
    throw chatError("Conversation not found.", 404);
  }
  const otherParticipant = conversation.participants.find(
    (id) => id.toString() !== userId.toString()
  );
  if (!otherParticipant) {
    throw chatError("Conversation not found.", 404);
  }
  const block = await UserBlock.exists({
    $or: [
      { blockerId: userId, blockedUserId: otherParticipant },
      { blockerId: otherParticipant, blockedUserId: userId },
    ],
  });
  if (block) throw chatError("Messaging is unavailable for this conversation.", 403);
}

function safeFileName(fileName) {
  return (fileName || "image")
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .slice(0, 120) || "image";
}

export function serializeMessage(message) {
  const conversationId = message.conversationId.toString();
  return {
    id: message.id || message._id.toString(),
    conversationId,
    senderId: message.senderId.toString(),
    text: message.text,
    attachments: message.attachments.map((attachment) => ({
      id: attachment.fileId.toString(),
      name: attachment.name,
      contentType: attachment.contentType,
      size: attachment.size,
      url: `/api/chat/conversations/${conversationId}/attachments/${attachment.fileId.toString()}`,
    })),
    createdAt: message.createdAt,
    readAt: message.readAt,
  };
}

export async function sendChatMessage(conversationId, userId, { text, files = [] }) {
  const conversation = await getConversationForUser(conversationId, userId);
  await ensureConversationCanSend(conversation, userId);

  const normalizedText = sanitizeMessageText(text);
  if (normalizedText.length > maximumMessageLength) {
    throw chatError(`Messages can be up to ${maximumMessageLength} characters.`, 400);
  }
  if (files.length > maximumAttachmentsPerMessage || files.some((file) => !isValidChatImage(file))) {
    throw chatError("Attach up to three valid JPG or PNG images, each no larger than 5 MB.", 400);
  }
  if (!normalizedText && !files.length) {
    throw chatError("Write a message or attach an image.", 400);
  }

  const savedFileIds = [];
  let createdMessageId = null;
  try {
    const attachments = [];
    for (const file of files) {
      const fileId = await saveChatAttachment(file);
      savedFileIds.push(fileId);
      attachments.push({
        fileId,
        name: safeFileName(file.originalname),
        contentType: file.mimetype,
        size: file.size,
      });
    }

    const message = await Message.create({
      conversationId: conversation._id,
      senderId: userId,
      text: normalizedText,
      attachments,
    });
    createdMessageId = message._id;

    await Conversation.updateOne(
      { _id: conversation._id },
      {
        $set: {
          lastMessageId: message._id,
          lastMessagePreview: normalizedText.slice(0, 120) || "Photo attachment",
          lastMessageAt: message.createdAt,
        },
      }
    );
    return serializeMessage(message);
  } catch (error) {
    const cleanupOperations = savedFileIds.map(removeChatAttachment);
    if (createdMessageId) cleanupOperations.push(() => Message.deleteOne({ _id: createdMessageId }));
    const results = await Promise.allSettled(cleanupOperations.map((cleanup) => cleanup()));
    results.forEach((result) => {
      if (result.status === "rejected") console.error("Could not clean up a failed chat message:", result.reason);
    });
    throw error;
  }
}

export async function markConversationRead(conversationId, userId) {
  const conversation = await getConversationForUser(conversationId, userId);
  const readAt = new Date();
  const result = await Message.updateMany(
    {
      conversationId: conversation._id,
      senderId: { $ne: userId },
      readAt: null,
    },
    { $set: { readAt } }
  );
  return { readAt, count: result.modifiedCount };
}

export function serializeConversation(conversation, userId, unreadCount, onlineUsers, isBlocked = false) {
  const otherParticipant = conversation.participants.find(
    (participant) => participant._id.toString() !== userId.toString()
  );
  const report = conversation.reportId;
  const otherId = otherParticipant?._id.toString();
  return {
    id: conversation.id || conversation._id.toString(),
    item: report && typeof report === "object" ? {
      id: report._id.toString(),
      name: report.name,
      type: report.type,
      status: report.status,
    } : null,
    participant: otherParticipant ? {
      id: otherId,
      name: otherParticipant.name,
      isOnline: Boolean(onlineUsers?.has(otherId)),
    } : null,
    lastMessage: conversation.lastMessagePreview,
    lastMessageAt: conversation.lastMessageAt,
    unreadCount,
    isBlocked,
    createdAt: conversation.createdAt,
  };
}
