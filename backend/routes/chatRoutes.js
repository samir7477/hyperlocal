import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import {
  getAttachment,
  getConversation,
  listConversations,
  listMessages,
  markRead,
  postMessage,
  removeBlock,
  reportParticipant,
  setBlocked,
  startConversation,
} from "../controllers/chatController.js";
import { requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ message: "Please wait before sending more chat messages." }),
});
const actionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ message: "Please wait before trying that chat action again." }),
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (req, file, callback) => {
    if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
      const error = new Error("Only JPG and PNG chat attachments are accepted.");
      error.statusCode = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

function parseAttachments(req, res, next) {
  upload.array("images", 3)(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
      return res.status(status).json({
        message: status === 413
          ? "Each chat image must be 5 MB or smaller."
          : "Attach up to three images per message.",
      });
    }
    if (error) return next(error);
    return next();
  });
}

router.use(requireAuth);
router.get("/conversations", asyncHandler(listConversations));
router.post("/conversations", actionLimiter, asyncHandler(startConversation));
router.get("/conversations/:id", asyncHandler(getConversation));
router.get("/conversations/:id/messages", asyncHandler(listMessages));
router.post("/conversations/:id/messages", messageLimiter, parseAttachments, asyncHandler(postMessage));
router.post("/conversations/:id/read", asyncHandler(markRead));
router.post("/conversations/:id/block", actionLimiter, asyncHandler(setBlocked));
router.post("/conversations/:id/unblock", actionLimiter, asyncHandler(removeBlock));
router.post("/conversations/:id/report", actionLimiter, asyncHandler(reportParticipant));
router.get("/conversations/:id/attachments/:attachmentId", asyncHandler(getAttachment));

export default router;
