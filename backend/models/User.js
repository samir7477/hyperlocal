import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 16,
    },
    passwordHash: { type: String, required: true, select: false },
    sessionVersion: { type: Number, default: 0, min: 0 },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    verificationMethod: { type: String, enum: ["email", "phone"] },
    accountStatus: {
      type: String,
      enum: ["pending", "active", "suspended"],
      default: "active",
      index: true,
    },
  },
  { timestamps: true, autoIndex: false }
);

userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: "string" } } }
);
userSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: "string" } } }
);
userSchema.index({ accountStatus: 1 });

export default mongoose.models.User || mongoose.model("User", userSchema);
