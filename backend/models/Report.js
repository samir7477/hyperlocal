import mongoose from "mongoose";

const reportSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["lost", "found"], required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    location: { type: String, required: true, trim: true, maxlength: 200 },
    date: { type: Date, required: true },
    contact: { type: String, required: true, trim: true, maxlength: 200 },
    imageIds: [{ type: mongoose.Schema.Types.ObjectId }],
    status: {
      type: String,
      enum: ["open", "claimed", "returned", "closed"],
      default: "open",
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

reportSchema.index({ name: "text", description: "text", location: "text" });

export default mongoose.models.Report || mongoose.model("Report", reportSchema);
