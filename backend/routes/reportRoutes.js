import { Router } from "express";
import multer from "multer";
import {
  createClaim,
  createReport,
  deleteMyReport,
  getReport,
  listMyReports,
  listReports,
} from "../controllers/reportController.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024, files: 5 },
  fileFilter: (req, file, callback) => {
    if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
      return callback(new Error("Only JPG and PNG images are accepted."));
    }
    return callback(null, true);
  },
});

router.get("/", asyncHandler(listReports));
router.get("/mine", requireAuth, asyncHandler(listMyReports));
router.delete("/:id", requireAuth, asyncHandler(deleteMyReport));
router.get("/:id", optionalAuth, asyncHandler(getReport));
router.post("/", requireAuth, upload.array("images", 5), asyncHandler(createReport));
router.post("/:id/claims", requireAuth, asyncHandler(createClaim));

export default router;
