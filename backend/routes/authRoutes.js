import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
  login,
  register,
  resendOtp,
  sendOtp,
  verificationStatus,
  verifyOtpController,
} from "../controllers/authController.js";
import { requireOtpVerification } from "../middleware/auth.js";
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

router.post("/register", registrationLimit, asyncHandler(register));
router.post("/login", loginLimit, asyncHandler(login));
router.post("/send-otp", requireOtpVerification, otpGenerationLimit, asyncHandler(sendOtp));
router.post("/resend-otp", requireOtpVerification, otpGenerationLimit, asyncHandler(resendOtp));
router.post("/verify-otp", requireOtpVerification, otpVerificationLimit, asyncHandler(verifyOtpController));
router.get("/verification-status", requireOtpVerification, asyncHandler(verificationStatus));

export default router;
