import mongoose from "mongoose";

const otpChallengeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    channel: { type: String, enum: ["email", "phone"], required: true },
    purpose: { type: String, enum: ["signup", "contact-change"], required: true, default: "signup" },
    otpHash: { type: String, default: null },
    pendingContact: { type: String, default: null, maxlength: 254 },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, min: 0, default: 0 },
    resendAfter: { type: Date, required: true },
    verifiedAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

otpChallengeSchema.index({ userId: 1, channel: 1, purpose: 1 }, { unique: true });
otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.OTPChallenge || mongoose.model("OTPChallenge", otpChallengeSchema);
