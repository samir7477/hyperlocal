import mongoose from "mongoose";
import ChatReport from "../models/ChatReport.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import Report from "../models/Report.js";
import UserBlock from "../models/UserBlock.js";
import {
  ensureConversationCanSend,
  getConversationForUser,
  markConversationRead,
  sendChatMessage,
  serializeConversation,
  serializeMessage,
} from "../services/chatService.js";
import { streamChatAttachment } from "../utils/chatAttachments.js";
import { parseMessagePageSize } from "../utils/chatValidation.js";

const reportReasons = new Set(["spam", "harassment", "inappropriate", "other"]);

function getOnlineUsers(req) {
  return req.app.get("chatOnlineUsers")?.() || new Set();
}

function emitToConversation(req, conversationId, event, payload) {
  req.app.get("io")?.to(`conversation:${conversationId}`).emit(event, payload);
}

function blockFilter(userId, otherUserId) {
  return {
    $or: [
      { blockerId: userId, blockedUserId: otherUserId },
      { blockerId: otherUserId, blockedUserId: userId },
    ],
  };
}

export async function listConversations(req, res) {
  const conversations = await Conversation.find({ participants: req.user.id })
    .sort({ lastMessageAt: -1 })
    .limit(100)
    .populate("participants", "name")
    .populate("reportId", "name type status")
    .lean({ getters: false });
  if (!conversations.length) return res.json({ conversations: [] });

  const counts = await Message.aggregate([
    {
      $match: {
        conversationId: { $in: conversations.map((conversation) => conversation._id) },
        senderId: { $ne: new mongoose.Types.ObjectId(req.user.id) },
        readAt: null,
      },
    },
    { $group: { _id: "$conversationId", count: { $sum: 1 } } },
  ]);
  const unreadCounts = new Map(counts.map(({ _id, count }) => [_id.toString(), count]));
  const counterpartIds = conversations.map((conversation) =>
    conversation.participants.find((participant) => participant._id.toString() !== req.user.id)?._id
  ).filter(Boolean);
  const blocks = await UserBlock.find({
    $or: [
      { blockerId: req.user.id, blockedUserId: { $in: counterpartIds } },
      { blockerId: { $in: counterpartIds }, blockedUserId: req.user.id },
    ],
  }).select("blockerId blockedUserId").lean();
  const blockedUserIds = new Set(blocks.map((block) =>
    block.blockerId.toString() === req.user.id ? block.blockedUserId.toString() : block.blockerId.toString()
  ));
  const onlineUsers = getOnlineUsers(req);
  return res.json({
    conversations: conversations.map((conversation) =>
      serializeConversation(
        conversation,
        req.user.id,
        unreadCounts.get(conversation._id.toString()) || 0,
        onlineUsers,
        blockedUserIds.has(
          conversation.participants.find((participant) => participant._id.toString() !== req.user.id)?._id.toString()
        )
      )
    ),
  });
}

export async function startConversation(req, res) {
  const reportId = req.body?.itemId;
  if (!mongoose.isValidObjectId(reportId)) {
    return res.status(400).json({ message: "Invalid item report ID." });
  }
  const report = await Report.findById(reportId).select("_id userId name type status");
  if (!report || report.status !== "open") {
    return res.status(404).json({ message: "This item is not available for a new conversation." });
  }
  if (report.userId.toString() === req.user.id) {
    return res.status(403).json({ message: "You cannot start a conversation with yourself." });
  }
  if (await UserBlock.exists(blockFilter(req.user.id, report.userId))) {
    return res.status(403).json({ message: "Messaging is unavailable for this conversation." });
  }

  const participantIds = [report.userId.toString(), req.user.id].sort();
  const participantKey = participantIds.join(":");
  let conversation = await Conversation.findOne({ reportId: report._id, participantKey });
  if (!conversation) {
    try {
      conversation = await Conversation.findOneAndUpdate(
        { reportId: report._id, participantKey },
        {
          $setOnInsert: {
            reportId: report._id,
            participants: participantIds,
            participantKey,
            createdBy: req.user.id,
          },
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      conversation = await Conversation.findOne({ reportId: report._id, participantKey });
      if (!conversation) throw error;
    }
  }

  await conversation.populate("participants", "name");
  await conversation.populate("reportId", "name type status");
  return res.status(200).json({
    conversation: serializeConversation(conversation, req.user.id, 0, getOnlineUsers(req), false),
  });
}

export async function getConversation(req, res) {
  const conversation = await getConversationForUser(req.params.id, req.user.id);
  await conversation.populate("participants", "name");
  await conversation.populate("reportId", "name type status");
  const unreadCount = await Message.countDocuments({
    conversationId: conversation._id,
    senderId: { $ne: req.user.id },
    readAt: null,
  });
  const otherParticipant = conversation.participants.find(
    (participant) => participant._id.toString() !== req.user.id
  )?._id;
  const isBlocked = Boolean(await UserBlock.exists(blockFilter(req.user.id, otherParticipant)));
  return res.json({
    conversation: serializeConversation(conversation, req.user.id, unreadCount, getOnlineUsers(req), isBlocked),
  });
}

export async function listMessages(req, res) {
  const conversation = await getConversationForUser(req.params.id, req.user.id);
  const limit = parseMessagePageSize(req.query.limit);
  const query = { conversationId: conversation._id };
  if (req.query.before !== undefined) {
    if (!mongoose.isValidObjectId(req.query.before)) {
      return res.status(400).json({ message: "Invalid message cursor." });
    }
    query._id = { $lt: new mongoose.Types.ObjectId(req.query.before) };
  }

  const page = await Message.find(query).sort({ _id: -1 }).limit(limit + 1);
  const hasMore = page.length > limit;
  const messages = page.slice(0, limit).reverse();
  return res.json({
    messages: messages.map(serializeMessage),
    nextCursor: hasMore ? messages[0]._id.toString() : null,
  });
}

export async function postMessage(req, res) {
  const message = await sendChatMessage(req.params.id, req.user.id, {
    text: req.body?.text,
    files: req.files || [],
  });
  emitToConversation(req, req.params.id, "message:new", message);
  return res.status(201).json({ message });
}

export async function markRead(req, res) {
  const result = await markConversationRead(req.params.id, req.user.id);
  const payload = {
    conversationId: req.params.id,
    readerId: req.user.id,
    readAt: result.readAt,
  };
  emitToConversation(req, req.params.id, "messages:read", payload);
  return res.json({ readAt: result.readAt, count: result.count });
}

export async function setBlocked(req, res) {
  const conversation = await getConversationForUser(req.params.id, req.user.id);
  const otherParticipant = conversation.participants.find((id) => id.toString() !== req.user.id);
  try {
    await UserBlock.updateOne(
      { blockerId: req.user.id, blockedUserId: otherParticipant },
      { $setOnInsert: { blockerId: req.user.id, blockedUserId: otherParticipant } },
      { upsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  emitToConversation(req, req.params.id, "conversation:blocked", {
    conversationId: req.params.id,
  });
  return res.json({ blocked: true });
}

export async function removeBlock(req, res) {
  const conversation = await getConversationForUser(req.params.id, req.user.id);
  const otherParticipant = conversation.participants.find((id) => id.toString() !== req.user.id);
  await UserBlock.deleteOne({ blockerId: req.user.id, blockedUserId: otherParticipant });
  const stillBlocked = Boolean(await UserBlock.exists(blockFilter(req.user.id, otherParticipant)));
  if (!stillBlocked) {
    emitToConversation(req, req.params.id, "conversation:unblocked", {
      conversationId: req.params.id,
    });
  }
  return res.json({ blocked: stillBlocked });
}

export async function reportParticipant(req, res) {
  const conversation = await getConversationForUser(req.params.id, req.user.id);
  if (!reportReasons.has(req.body?.reason)) {
    return res.status(400).json({ message: "Choose a valid reason for reporting this user." });
  }
  const reportedUserId = conversation.participants.find(
    (participant) => participant.toString() !== req.user.id
  );
  try {
    await ChatReport.create({
      conversationId: conversation._id,
      reporterId: req.user.id,
      reportedUserId,
      reason: req.body.reason,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "You have already reported this conversation." });
    }
    throw error;
  }
  return res.status(201).json({ message: "Your report was submitted for review." });
}

export async function getAttachment(req, res, next) {
  try {
    const conversation = await getConversationForUser(req.params.id, req.user.id);
    if (!mongoose.isValidObjectId(req.params.attachmentId)) {
      return res.status(400).json({ message: "Invalid attachment ID." });
    }
    const fileId = new mongoose.Types.ObjectId(req.params.attachmentId);
    const message = await Message.findOne({
      conversationId: conversation._id,
      "attachments.fileId": fileId,
    }).select("_id");
    if (!message) return res.status(404).json({ message: "Attachment not found." });

    const file = await mongoose.connection.db.collection("chatAttachments.files").findOne({ _id: fileId });
    if (!file || !["image/jpeg", "image/png"].includes(file.contentType)) {
      return res.status(404).json({ message: "Attachment not found." });
    }
    res.set("Content-Type", file.contentType);
    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Content-Disposition", "inline");
    return streamChatAttachment(fileId, res, next);
  } catch (error) {
    return next(error);
  }
}
