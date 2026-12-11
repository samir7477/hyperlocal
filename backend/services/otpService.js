import mongoose from "mongoose";
import OTPChallenge from "../models/OTPChallenge.js";
import User from "../models/User.js";
import { sendVerificationEmail } from "./emailService.js";
import { sendVerificationSms } from "./smsService.js";
import {
  canActivateAccount,
  evaluateOtpChallenge,
  generateOtp,
  getOtpSettings,
  hashOtp,
  maskEmail,
  maskPhone,
} from "../utils/otpSecurity.js";

const channels = new Set(["email", "phone"]);

function otpError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function getChallengeFilter(userId, channel) {
  return { userId, channel, purpose: "signup" };
}

export async function getVerificationStatus(userId) {
  if (!mongoose.isValidObjectId(userId)) {
    return {
      email: null,
      phone: null,
      emailVerified: false,
      phoneVerified: false,
      complete: false,
      accountStatus: "pending",
      verificationMethod: null,
      expiresInMinutes: getOtpSettings().expiryMinutes,
      resendAfter: { email: null, phone: null },
      expiresAt: { email: null, phone: null },
    };
  }
  const user = await User.findById(userId)
    .select("email phone emailVerified phoneVerified verificationMethod accountStatus");
  if (!user) {
    return {
      email: null,
      phone: null,
      emailVerified: false,
      phoneVerified: false,
      complete: false,
      accountStatus: "pending",
      verificationMethod: null,
      expiresInMinutes: getOtpSettings().expiryMinutes,
      resendAfter: { email: null, phone: null },
      expiresAt: { email: null, phone: null },
    };
  }
  const challenges = await OTPChallenge.find({ userId: user._id, purpose: "signup" })
    .select("channel resendAfter expiresAt verifiedAt")
    .lean();
  const byChannel = new Map(challenges.map((challenge) => [challenge.channel, challenge]));
  const emailVerified = user.emailVerified === true;
  const phoneVerified = user.phoneVerified === true;
  return {
    email: user.email ? maskEmail(user.email) : null,
    phone: user.phone ? maskPhone(user.phone) : null,
    emailVerified,
    phoneVerified,
    complete: user.accountStatus === "active" &&
      canActivateAccount(user.verificationMethod, emailVerified, phoneVerified),
    accountStatus: user.accountStatus || "active",
    verificationMethod: user.verificationMethod || null,
    expiresInMinutes: getOtpSettings().expiryMinutes,
    resendAfter: {
      email: byChannel.get("email")?.resendAfter || null,
      phone: byChannel.get("phone")?.resendAfter || null,
    },
    expiresAt: {
      email: byChannel.get("email")?.expiresAt || null,
      phone: byChannel.get("phone")?.expiresAt || null,
    },
  };
}

async function setVerifiedChannel(userId, channel) {
  const field = channel === "email" ? "emailVerified" : "phoneVerified";
  const updated = await User.updateOne(
    { _id: userId, accountStatus: "pending", verificationMethod: channel },
    { $set: { [field]: true } }
  );
  if (updated.matchedCount !== 1) throw otpError("Verification session is no longer available.", 410);
  await User.updateOne(
    { _id: userId, accountStatus: "pending", verificationMethod: channel, [field]: true },
    { $set: { accountStatus: "active" } }
  );
}

export async function selectVerificationMethod(userId, channel) {
  if (!channels.has(channel)) throw otpError("Choose email or mobile verification.", 400);
  let user = await User.findById(userId)
    .select("email phone emailVerified phoneVerified verificationMethod accountStatus");
  if (!user || user.accountStatus !== "pending") {
    throw otpError("This verification session is no longer available.", 410);
  }
  if (channel === "email" ? !user.email : !user.phone) {
    throw otpError("That contact method was not provided during registration.", 400);
  }
  if (user.verificationMethod && user.verificationMethod !== channel) {
    throw otpError("Your verification method has already been selected.", 409);
  }
  if (!user.verificationMethod) {
    await User.updateOne(
      { _id: user._id, accountStatus: "pending", verificationMethod: null },
      { $set: { verificationMethod: channel } }
    );
    user = await User.findById(user._id)
      .select("email phone emailVerified phoneVerified verificationMethod accountStatus");
    if (!user || user.verificationMethod !== channel) {
      throw otpError("Your verification method has already been selected.", 409);
    }
  }
  const field = channel === "email" ? "emailVerified" : "phoneVerified";
  if (user[field]) {
    await User.updateOne(
      { _id: user._id, accountStatus: "pending", verificationMethod: channel, [field]: true },
      { $set: { accountStatus: "active" } }
    );
    return User.findById(user._id)
      .select("email phone emailVerified phoneVerified verificationMethod accountStatus");
  }
  return user;
}

async function deliverOtp(user, channel, otp) {
  const settings = getOtpSettings();
  if (channel === "email") {
    await sendVerificationEmail(user.email, user.name, otp, settings.expiryMinutes);
  } else {
    await sendVerificationSms(user.phone, otp);
  }
}

export async function issueOtp(userId, channel) {
  if (!channels.has(channel)) throw otpError("Choose email or mobile verification.", 400);
  const user = await User.findById(userId)
    .select("name email phone emailVerified phoneVerified verificationMethod accountStatus");
  if (!user || user.accountStatus !== "pending") {
    throw otpError("This verification session is no longer available.", 410);
  }
  if (user.verificationMethod !== channel || (channel === "email" ? !user.email : !user.phone)) {
    throw otpError("This channel is not the selected verification method.", 400);
  }
  const verified = channel === "email" ? user.emailVerified : user.phoneVerified;
  if (verified) throw otpError("This channel is already verified.", 409);

  const settings = getOtpSettings();
  const now = new Date();
  const otp = generateOtp();
  const expiresAt = new Date(now.getTime() + settings.expiryMinutes * 60_000);
  const resendAfter = new Date(now.getTime() + settings.resendSeconds * 1000);
  const challengeFilter = getChallengeFilter(user._id, channel);
  const updateFilter = {
    ...challengeFilter,
    resendAfter: { $lte: now },
  };
  let challenge;
  try {
    challenge = await OTPChallenge.findOneAndUpdate(
      updateFilter,
      {
        $set: {
          otpHash: hashOtp(user._id, channel, otp),
          expiresAt,
          resendAfter,
          attempts: 0,
          verifiedAt: null,
        },
        $setOnInsert: {
          userId: user._id,
          channel,
          purpose: "signup",
          createdAt: now,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  if (!challenge || challenge.otpHash !== hashOtp(user._id, channel, otp)) {
    const current = await OTPChallenge.findOne(challengeFilter).select("resendAfter verifiedAt");
    const seconds = current?.resendAfter
      ? Math.max(1, Math.ceil((current.resendAfter.getTime() - Date.now()) / 1000))
      : settings.resendSeconds;
    const error = otpError(`Please wait ${seconds} seconds before requesting another code.`, 429);
    error.retryAfterSeconds = seconds;
    throw error;
  }

  try {
    await deliverOtp(user, channel, otp);
  } catch (error) {
    await OTPChallenge.updateOne(
      { _id: challenge._id, otpHash: challenge.otpHash, verifiedAt: null },
      { $set: { otpHash: null, expiresAt: now, resendAfter: now } }
    );
    const providerNotConfigured = error.code === "OTP_PROVIDER_NOT_CONFIGURED";
    console.error(
      `OTP delivery failed for ${channel}:`,
      providerNotConfigured ? "provider-not-configured" : "provider-error"
    );
    if (providerNotConfigured) {
      const provider = channel === "email" ? "Email" : "SMS";
      throw otpError(`${provider} verification is not configured on the server. Please contact support.`, 503);
    }
    throw otpError("We could not deliver a verification code. Please try again later.", 502);
  }
  return { resendAfter };
}

export async function startOtpVerification(user, channel) {
  if (!channels.has(channel)) {
    return { channels: [], delivered: false, failedChannels: [] };
  }
  let result;
  try {
    await issueOtp(user._id, channel);
    result = { channel, delivered: true };
  } catch (error) {
    if (!error.statusCode) throw error;
    const reason = error.statusCode === 429
      ? "cooldown"
      : error.statusCode === 503 ? "not_configured" : "failed";
    result = { channel, delivered: false, reason, message: error.message };
  }
  return {
    channels: [result],
    delivered: result.delivered,
    failedChannels: !result.delivered && result.reason !== "cooldown" ? [channel] : [],
  };
}

export async function verifyOtp(userId, channel, otp) {
  if (!channels.has(channel)) throw otpError("Choose email or mobile verification.", 400);
  if (!mongoose.isValidObjectId(userId)) {
    throw otpError("This verification session is no longer available.", 410);
  }
  const settings = getOtpSettings();
  const user = await User.findById(userId)
    .select("email phone emailVerified phoneVerified verificationMethod accountStatus");
  if (!user || user.accountStatus !== "pending") {
    throw otpError("This verification session is no longer available.", 410);
  }
  if (user.verificationMethod !== channel || (channel === "email" ? !user.email : !user.phone)) {
    throw otpError("This channel is not the selected verification method.", 400);
  }
  if (channel === "email" ? user.emailVerified : user.phoneVerified) {
    throw otpError("This channel is already verified.", 409);
  }

  const challengeFilter = getChallengeFilter(user._id, channel);
  for (let retry = 0; retry < 5; retry += 1) {
    const challenge = await OTPChallenge.findOne(challengeFilter);
    const now = new Date();
    const evaluation = evaluateOtpChallenge(
      challenge,
      user._id,
      channel,
      otp,
      now,
      settings.maxAttempts
    );
    if (evaluation.status === "unavailable") {
      throw otpError("The code is invalid or expired. Request a new one.", 410);
    }
    if (evaluation.status === "used") throw otpError("This code has already been used.", 409);
    if (evaluation.status === "expired") {
      throw otpError("This code has expired. Request a new one.", 410);
    }
    if (evaluation.status === "exhausted") {
      throw otpError("Too many incorrect attempts. Request a new code after the resend cooldown.", 429);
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
      await setVerifiedChannel(user._id, channel);
      return getVerificationStatus(user._id);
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
      throw otpError("Too many incorrect attempts. Request a new code after the resend cooldown.", 429);
    }
    throw otpError("That verification code is incorrect.", 400);
  }
  throw otpError("This code was just used or changed. Please try again.", 409);
}
