import mongoose from "mongoose";

const chatReportSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reportedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reason: {
      type: String,
      required: true,
      enum: ["spam", "harassment", "inappropriate", "other"],
    },
    status: { type: String, enum: ["open", "reviewed"], default: "open" },
  },
  { timestamps: true }
);

chatReportSchema.index({ conversationId: 1, reporterId: 1 }, { unique: true });

export default mongoose.models.ChatReport || mongoose.model("ChatReport", chatReportSchema);
