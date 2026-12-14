import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  forgotPassword,
  changePassword,
  getProfile,
  login,
  register,
  resetPassword,
  resendOtp,
  sendOtp,
  updateProfile,
  requestContactChange,
  verifyContactChange,
  verificationStatus,
  verifyOtpController,
} from "../controllers/authController.js";
import { requireAuth, requireOtpVerification } from "../middleware/auth.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();
const registrationLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many registration attempts. Please try again later." },
});
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many sign-in attempts. Please try again later." },
});
const passwordResetRequestLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password reset requests. Please try again later." },
});
const passwordResetLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password reset attempts. Please try again later." },
});
const otpGenerationLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many verification code requests. Please try again later." },
});
const otpVerificationLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many verification attempts. Please try again later." },
});
const contactChangeRequestLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many contact update requests. Please try again later." },
});
const contactChangeVerificationLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many contact verification attempts. Please try again later." },
});
const passwordChangeLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many password change attempts. Please try again later." },
});

router.post("/register", registrationLimit, asyncHandler(register));
router.post("/login", loginLimit, asyncHandler(login));
router.get("/me", requireAuth, asyncHandler(getProfile));
router.patch("/me", requireAuth, asyncHandler(updateProfile));
router.patch("/password", requireAuth, passwordChangeLimit, asyncHandler(changePassword));
router.post("/contact-change", requireAuth, contactChangeRequestLimit, asyncHandler(requestContactChange));
router.post("/contact-change/verify", requireAuth, contactChangeVerificationLimit, asyncHandler(verifyContactChange));
router.post("/forgot-password", passwordResetRequestLimit, asyncHandler(forgotPassword));
router.post("/reset-password", passwordResetLimit, asyncHandler(resetPassword));
router.post("/send-otp", requireOtpVerification, otpGenerationLimit, asyncHandler(sendOtp));
router.post("/resend-otp", requireOtpVerification, otpGenerationLimit, asyncHandler(resendOtp));
router.post("/verify-otp", requireOtpVerification, otpVerificationLimit, asyncHandler(verifyOtpController));
router.get("/verification-status", requireOtpVerification, asyncHandler(verificationStatus));

export default router;
