import mongoose from "mongoose";
import { Server } from "socket.io";
import Conversation from "../models/Conversation.js";
import User from "../models/User.js";
import {
  ensureConversationCanSend,
  getConversationForUser,
  markConversationRead,
  sendChatMessage,
} from "./chatService.js";
import { verifyToken } from "../middleware/auth.js";

const messageEventsPerMinute = 20;
const otherEventsPerMinute = 120;

function roomFor(conversationId) {
  return `conversation:${conversationId}`;
}

function acknowledgement(callback, result) {
  if (typeof callback === "function") callback(result);
}

export function createChatSocketServer(server, allowedOrigins) {
  const io = new Server(server, {
    cors: { origin: allowedOrigins, methods: ["GET", "POST"] },
    maxHttpBufferSize: 64 * 1024,
  });
  const userSockets = new Map();
  const messageRates = new Map();
  const eventRates = new Map();

  io.use(async (socket, next) => {
    try {
      const principal = verifyToken(socket.handshake.auth?.token);
      if (!mongoose.isValidObjectId(principal.id)) {
        return next(new Error("Please sign in to connect to chat."));
      }
      const user = await User.findById(principal.id).select("accountStatus sessionVersion");
      if (!user || user.accountStatus !== "active" ||
          principal.sessionVersion !== (user.sessionVersion || 0)) {
        return next(new Error("Please sign in again to connect to chat."));
      }
      socket.data.user = principal;
      return next();
    } catch {
      return next(new Error("Please sign in to connect to chat."));
    }
  });

  function isRateLimited(userId) {
    const now = Date.now();
    const entry = messageRates.get(userId);
    if (!entry || now - entry.startedAt >= 60_000) {
      messageRates.set(userId, { startedAt: now, count: 1 });
      return false;
    }
    entry.count += 1;
    return entry.count > messageEventsPerMinute;
  }

  function isOtherEventRateLimited(userId) {
    const now = Date.now();
    const entry = eventRates.get(userId);
    if (!entry || now - entry.startedAt >= 60_000) {
      eventRates.set(userId, { startedAt: now, count: 1 });
      return false;
    }
    entry.count += 1;
    return entry.count > otherEventsPerMinute;
  }

  async function emitPresence(userId, isOnline) {
    const conversations = await Conversation.find({ participants: userId }).select("_id").lean();
    for (const conversation of conversations) {
      io.to(roomFor(conversation._id.toString())).emit("presence:update", { userId, isOnline });
    }
  }

  io.on("connection", (socket) => {
    const userId = socket.data.user.id;
    socket.join(`user:${userId}`);
    const sockets = userSockets.get(userId) || new Set();
    const becameOnline = sockets.size === 0;
    sockets.add(socket.id);
    userSockets.set(userId, sockets);
    if (becameOnline) emitPresence(userId, true).catch((error) => console.error("Could not publish chat presence:", error));

    socket.on("conversation:join", async (payload, callback) => {
      if (isOtherEventRateLimited(userId)) {
        acknowledgement(callback, { error: "Please wait before using chat again." });
        return;
      }
      try {
        const conversation = await getConversationForUser(payload?.conversationId, userId);
        const room = roomFor(conversation.id);
        await socket.join(room);
        const onlineUsers = conversation.participants
          .map((participant) => participant.toString())
          .filter((participantId) => userSockets.has(participantId));
        acknowledgement(callback, { ok: true, onlineUsers });
      } catch (error) {
        acknowledgement(callback, { error: error.statusCode ? error.message : "Could not join this conversation." });
      }
    });

    socket.on("message:send", async (payload, callback) => {
      if (isRateLimited(userId)) {
        acknowledgement(callback, { error: "Please wait before sending more chat messages." });
        return;
      }
      try {
        const message = await sendChatMessage(payload?.conversationId, userId, { text: payload?.text });
        io.to(roomFor(message.conversationId)).emit("message:new", message);
        acknowledgement(callback, { ok: true, message });
      } catch (error) {
        acknowledgement(callback, { error: error.statusCode ? error.message : "Could not send your message." });
      }
    });

    socket.on("typing", async (payload) => {
      if (isOtherEventRateLimited(userId)) return;
      try {
        const conversation = await getConversationForUser(payload?.conversationId, userId);
        await ensureConversationCanSend(conversation, userId);
        socket.to(roomFor(conversation.id)).emit("typing", {
          conversationId: conversation.id,
          userId,
          isTyping: Boolean(payload?.isTyping),
        });
      } catch {
        socket.emit("chat:error", { message: "Could not update typing status." });
      }
    });

    socket.on("messages:read", async (payload, callback) => {
      if (isOtherEventRateLimited(userId)) {
        acknowledgement(callback, { error: "Please wait before using chat again." });
        return;
      }
      try {
        const result = await markConversationRead(payload?.conversationId, userId);
        const receipt = {
          conversationId: payload.conversationId,
          readerId: userId,
          readAt: result.readAt,
        };
        io.to(roomFor(payload.conversationId)).emit("messages:read", receipt);
        acknowledgement(callback, { ok: true, ...receipt });
      } catch (error) {
        acknowledgement(callback, { error: error.statusCode ? error.message : "Could not mark messages as read." });
      }
    });

    socket.on("disconnect", () => {
      const currentSockets = userSockets.get(userId);
      currentSockets?.delete(socket.id);
      if (currentSockets?.size === 0) {
        userSockets.delete(userId);
        emitPresence(userId, false).catch((error) => console.error("Could not publish chat presence:", error));
      }
      if (messageRates.size > 10_000 || eventRates.size > 10_000) {
        const cutoff = Date.now() - 60_000;
        for (const [id, entry] of messageRates) {
          if (entry.startedAt < cutoff) messageRates.delete(id);
        }
        for (const [id, entry] of eventRates) {
          if (entry.startedAt < cutoff) eventRates.delete(id);
        }
      }
    });
  });

  return { io, onlineUserIds: () => new Set(userSockets.keys()) };
}
