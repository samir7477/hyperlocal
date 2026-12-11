import mongoose from "mongoose";

const attachmentSchema = new mongoose.Schema(
  {
    fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, maxlength: 120 },
    contentType: { type: String, enum: ["image/jpeg", "image/png"], required: true },
    size: { type: Number, required: true, min: 1, max: 5 * 1024 * 1024 },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    text: { type: String, trim: true, maxlength: 2000, default: "" },
    attachments: { type: [attachmentSchema], default: [] },
    readAt: { type: Date, default: null },
  },
  { timestamps: true }
);

messageSchema.index({ conversationId: 1, _id: -1 });
messageSchema.index({ conversationId: 1, senderId: 1, readAt: 1 });

export default mongoose.models.Message || mongoose.model("Message", messageSchema);
