import "dotenv/config";
import cors from "cors";
import express from "express";
import multer from "multer";
import { connectDatabase } from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import imageRoutes from "./routes/imageRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";

const app = express();
const port = Number(process.env.PORT) || 5000;
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", database: "connected" });
});
app.use("/api/auth", authRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/images", imageRoutes);

app.use((req, res) => {
  res.status(404).json({ message: "Endpoint not found." });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof multer.MulterError) {
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    const message = status === 413 ? "Each image must be 100 KB or smaller." : error.message;
    return res.status(status).json({ message });
  }
  if (error.message === "Only JPG and PNG images are accepted.") {
    return res.status(400).json({ message: error.message });
  }
  if (error.name === "ValidationError") {
    return res.status(400).json({ message: "Some report fields are invalid." });
  }
  if (error.code === 11000) {
    return res.status(409).json({ message: "An account with that email already exists." });
  }
  console.error("API request failed:", error);
  return res.status(500).json({ message: "Something went wrong. Please try again." });
});

try {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET must be set to a random value of at least 32 characters.");
  }
  await connectDatabase();
  app.listen(port, () => {
    console.log(`Hyer Local API listening on http://localhost:${port}`);
  });
} catch (error) {
  console.error("Could not start Hyer Local API:", error.message);
  process.exitCode = 1;
}
