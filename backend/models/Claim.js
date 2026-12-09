import mongoose from "mongoose";

const claimSchema = new mongoose.Schema(
  {
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Report",
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    details: { type: String, required: true, trim: true, maxlength: 1500 },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined"],
      default: "pending",
    },
  },
  { timestamps: true }
);

claimSchema.index({ reportId: 1, userId: 1, status: 1 });

export default mongoose.models.Claim || mongoose.model("Claim", claimSchema);
