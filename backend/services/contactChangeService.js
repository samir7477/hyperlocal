import mongoose from "mongoose";
import OTPChallenge from "../models/OTPChallenge.js";
import PasswordResetToken from "../models/PasswordResetToken.js";
import User from "../models/User.js";
import { sendContactChangeEmail } from "./emailService.js";
import { sendVerificationSms } from "./smsService.js";
import {
  evaluateOtpChallenge,
  generateOtp,
  getOtpSettings,
  hashOtp,
  isValidEmail,
  normalizeEmail,
  normalizePhone,
} from "../utils/otpSecurity.js";

const contactChannels = new Set(["email", "phone"]);
const purpose = "contact-change";

function contactError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function getContactValue(channel, value) {
  if (channel === "email") {
    const email = normalizeEmail(value);
    return isValidEmail(email) ? email : "";
  }
  return normalizePhone(value);
}

function challengeFilter(userId, channel) {
  return { userId, channel, purpose };
}

async function deliverCode(user, channel, contact, otp, expiryMinutes) {
  if (channel === "email") {
    await sendContactChangeEmail(contact, user.name, otp, expiryMinutes);
  } else {
    await sendVerificationSms(contact, otp);
  }
}

export async function requestContactChange(userId, channel, value) {
  if (!contactChannels.has(channel)) {
    throw contactError("Choose email or mobile to update.", 400);
  }
  const contact = getContactValue(channel, value);
  if (!contact) {
    throw contactError(channel === "email"
      ? "Enter a valid email address."
      : "Enter a valid mobile number with country code.", 400);
  }

  const user = await User.findById(userId).select("name email phone accountStatus");
  if (!user || user.accountStatus !== "active") {
    throw contactError("Your account is no longer available.", 401);
  }
  const field = channel === "email" ? "email" : "phone";
  if (user[field] === contact) {
    throw contactError("That contact is already on your account.", 409);
  }
  if (await User.exists({ [field]: contact, _id: { $ne: user._id } })) {
    throw contactError(`That ${channel === "email" ? "email address" : "mobile number"} is already in use.`, 409);
  }

  const settings = getOtpSettings();
  const now = new Date();
  const otp = generateOtp();
  const expiresAt = new Date(now.getTime() + settings.expiryMinutes * 60_000);
  const resendAfter = new Date(now.getTime() + settings.resendSeconds * 1000);
  const filter = challengeFilter(user._id, channel);
  let challenge;
  try {
    challenge = await OTPChallenge.findOneAndUpdate(
      { ...filter, resendAfter: { $lte: now } },
      {
        $set: {
          otpHash: hashOtp(user._id, channel, otp),
          pendingContact: contact,
          expiresAt,
          resendAfter,
          attempts: 0,
          verifiedAt: null,
        },
        $setOnInsert: { ...filter, createdAt: now },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  if (!challenge || challenge.otpHash !== hashOtp(user._id, channel, otp)) {
    const current = await OTPChallenge.findOne(filter).select("resendAfter");
    const seconds = current?.resendAfter
      ? Math.max(1, Math.ceil((current.resendAfter.getTime() - Date.now()) / 1000))
      : settings.resendSeconds;
    throw contactError(`Please wait ${seconds} seconds before requesting another code.`, 429);
  }

  try {
    await deliverCode(user, channel, contact, otp, settings.expiryMinutes);
  } catch (error) {
    await OTPChallenge.updateOne(
      { _id: challenge._id, otpHash: challenge.otpHash, verifiedAt: null },
      { $set: { otpHash: null, pendingContact: null, expiresAt: now, resendAfter: now } }
    );
    const notConfigured = error.code === "OTP_PROVIDER_NOT_CONFIGURED";
    console.error(
      `Contact change code delivery failed for ${channel}:`,
      notConfigured ? "provider-not-configured" : "provider-error"
    );
    throw contactError(
      notConfigured
        ? `${channel === "email" ? "Email" : "SMS"} verification is not configured on the server. Please contact support.`
        : "We could not deliver a verification code. Please try again later.",
      notConfigured ? 503 : 502
    );
  }

  return { expiresAt, resendAfter };
}

export async function verifyContactChange(userId, channel, otp) {
  if (!contactChannels.has(channel)) {
    throw contactError("Choose email or mobile to update.", 400);
  }
  if (!mongoose.isValidObjectId(userId)) {
    throw contactError("Your account is no longer available.", 401);
  }

  const user = await User.findById(userId).select("accountStatus");
  if (!user || user.accountStatus !== "active") {
    throw contactError("Your account is no longer available.", 401);
  }
  const settings = getOtpSettings();
  const filter = challengeFilter(user._id, channel);
  for (let retry = 0; retry < 5; retry += 1) {
    const challenge = await OTPChallenge.findOne(filter);
    const now = new Date();
    const evaluation = evaluateOtpChallenge(
      challenge,
      user._id,
      channel,
      otp,
      now,
      settings.maxAttempts
    );
    if (evaluation.status === "unavailable" || !challenge?.pendingContact) {
      throw contactError("The code is invalid or expired. Request a new one.", 410);
    }
    if (evaluation.status === "used") throw contactError("This code has already been used.", 409);
    if (evaluation.status === "expired") {
      throw contactError("This code has expired. Request a new one.", 410);
    }
    if (evaluation.status === "exhausted") {
      throw contactError("Too many incorrect attempts. Request a new code after the resend cooldown.", 429);
    }

    if (evaluation.status === "valid") {
      const verified = await OTPChallenge.findOneAndUpdate(
        {
          _id: challenge._id,
          attempts: challenge.attempts,
          otpHash: challenge.otpHash,
          verifiedAt: null,
          expiresAt: { $gt: now },
        },
        { $set: { verifiedAt: now, otpHash: null } },
        { new: true }
      );
      if (!verified) continue;

      const field = channel === "email" ? "email" : "phone";
      const verifiedField = channel === "email" ? "emailVerified" : "phoneVerified";
      if (channel === "email") {
        await PasswordResetToken.deleteMany({ userId: user._id });
      }
      let updatedUser;
      try {
        updatedUser = await User.findOneAndUpdate(
          { _id: user._id, accountStatus: "active" },
          { $set: { [field]: challenge.pendingContact, [verifiedField]: true } },
          { new: true, runValidators: true }
        ).select("name email phone emailVerified phoneVerified accountStatus createdAt");
      } catch (error) {
        if (error.code !== 11000) throw error;
        await OTPChallenge.deleteOne({ _id: challenge._id });
        throw contactError("That contact is already in use. Choose a different one.", 409);
      }
      if (!updatedUser) {
        throw contactError("Your account is no longer available.", 401);
      }
      await OTPChallenge.deleteOne({ _id: challenge._id });
      return updatedUser;
    }

    const attempt = await OTPChallenge.updateOne(
      {
        _id: challenge._id,
        attempts: challenge.attempts,
        otpHash: challenge.otpHash,
        verifiedAt: null,
        expiresAt: { $gt: now },
      },
      { $inc: { attempts: 1 } }
    );
    if (attempt.modifiedCount !== 1) continue;
    if (challenge.attempts + 1 >= settings.maxAttempts) {
      throw contactError("Too many incorrect attempts. Request a new code after the resend cooldown.", 429);
    }
    throw contactError("That verification code is incorrect.", 400);
  }
  throw contactError("This code was just used or changed. Please try again.", 409);
}
