import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import PasswordResetToken from "../models/PasswordResetToken.js";
import User from "../models/User.js";
import {
  requestContactChange as requestContactChangeService,
  verifyContactChange as verifyContactChangeService,
} from "../services/contactChangeService.js";
import { sendPasswordResetEmail } from "../services/emailService.js";
import {
  getVerificationStatus,
  issueOtp,
  selectVerificationMethod,
  startOtpVerification,
  verifyOtp,
} from "../services/otpService.js";
import { isValidEmail, maskEmail, maskPhone, normalizeEmail, normalizePhone } from "../utils/otpSecurity.js";

function createToken(user, tokenUse) {
  const claims = { sub: user.id };
  if (tokenUse) claims.tokenUse = tokenUse;
  else claims.sessionVersion = user.sessionVersion || 0;
  return jwt.sign(claims, process.env.JWT_SECRET, {
    expiresIn: tokenUse === "otp-verification" ? "30m" : process.env.JWT_EXPIRES_IN || "7d",
  });
}

function authResponse(user) {
  return {
    token: createToken(user),
    user: { id: user.id, name: user.name, email: user.email || null },
  };
}

function verificationResponse(user, delivery) {
  return {
    verificationToken: createToken(user, "otp-verification"),
    email: user.email ? maskEmail(user.email) : null,
    phone: user.phone ? maskPhone(user.phone) : null,
    verificationMethod: user.verificationMethod || null,
    delivery,
  };
}

function normalizeName(value) {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim()
    : "";
}

function profileResponse(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email || null,
    phone: user.phone || null,
    emailVerified: user.emailVerified === true,
    phoneVerified: user.phoneVerified === true,
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
  };
}

function getCredentials(req) {
  const rawEmail = typeof req.body.email === "string" ? req.body.email.trim() : "";
  const rawPhone = typeof req.body.phone === "string" ? req.body.phone.trim() : "";
  return {
    name: normalizeName(req.body.name),
    email: rawEmail ? normalizeEmail(rawEmail) : undefined,
    phone: rawPhone ? normalizePhone(rawPhone) : undefined,
    hasEmail: Boolean(rawEmail),
    hasPhone: Boolean(rawPhone),
    password: typeof req.body.password === "string" ? req.body.password : "",
    confirmPassword: typeof req.body.confirmPassword === "string" ? req.body.confirmPassword : "",
  };
}

async function beginVerification(user, statusCode, res) {
  let delivery = { channels: [], delivered: false, failedChannels: [] };
  if (user.verificationMethod) {
    const field = user.verificationMethod === "email" ? "emailVerified" : "phoneVerified";
    if (user[field]) {
      await User.updateOne(
        {
          _id: user._id,
          accountStatus: "pending",
          verificationMethod: user.verificationMethod,
          [field]: true,
        },
        { $set: { accountStatus: "active" } }
      );
      user.accountStatus = "active";
    } else {
      delivery = await startOtpVerification(user, user.verificationMethod);
    }
  }
  return res.status(statusCode).json(verificationResponse(user, delivery));
}

export async function register(req, res) {
  const { name, email, phone, hasEmail, hasPhone, password, confirmPassword } = getCredentials(req);
  if (!name || name.length > 80) {
    return res.status(400).json({ message: "Enter a valid name." });
  }
  if (!hasEmail && !hasPhone) {
    return res.status(400).json({ message: "Enter an email address or mobile number." });
  }
  if (hasEmail && !isValidEmail(email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (hasPhone && !phone) {
    return res.status(400).json({ message: "Enter a valid mobile number with country code." });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be between 8 and 128 characters." });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ message: "Passwords do not match." });
  }

  const contacts = [];
  if (email) contacts.push({ email });
  if (phone) contacts.push({ phone });
  const existingUser = await User.findOne({ $or: contacts }).select("+passwordHash");
  if (existingUser) {
    if (
      existingUser.accountStatus === "pending" &&
      existingUser.email === email &&
      existingUser.phone === phone &&
      await bcrypt.compare(password, existingUser.passwordHash)
    ) {
      if (!existingUser.verificationMethod) {
        const method = email && !phone ? "email" : phone && !email ? "phone" : null;
        if (method) {
          await User.updateOne(
            { _id: existingUser._id, accountStatus: "pending", verificationMethod: null },
            { $set: { verificationMethod: method } }
          );
          existingUser.verificationMethod = method;
        }
      }
      return beginVerification(existingUser, 200, res);
    }
    return res.status(409).json({ message: "We could not create an account with those details. Sign in if you already have an account." });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  let user;
  try {
    user = await User.create({
      name,
      email,
      phone,
      passwordHash,
      emailVerified: false,
      phoneVerified: false,
      verificationMethod: email && !phone ? "email" : phone && !email ? "phone" : undefined,
      accountStatus: "pending",
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "We could not create an account with those details. Sign in if you already have an account." });
    }
    throw error;
  }
  return beginVerification(user, 201, res);
}

export async function login(req, res) {
  const identifier = typeof req.body.identifier === "string"
    ? req.body.identifier.trim()
    : typeof req.body.email === "string" ? req.body.email.trim() : "";
  const email = normalizeEmail(identifier);
  const phone = normalizePhone(identifier);
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const query = isValidEmail(email) ? { email } : phone ? { phone } : { email };
  const user = await User.findOne(query).select("+passwordHash");

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: "Email/mobile or password is incorrect." });
  }
  if (user.accountStatus === "suspended") {
    return res.status(403).json({ message: "This account is suspended. Contact support for help." });
  }
  if (user.accountStatus === "pending") {
    let alreadyVerifiedMethod = user.verificationMethod;
    if (alreadyVerifiedMethod) {
      const verified = alreadyVerifiedMethod === "email" ? user.emailVerified : user.phoneVerified;
      if (!verified) alreadyVerifiedMethod = null;
    } else {
      alreadyVerifiedMethod = user.emailVerified ? "email" : user.phoneVerified ? "phone" : null;
    }
    if (!alreadyVerifiedMethod) {
      return res.status(403).json({ message: "Verify your selected contact method before signing in." });
    }
    const activated = await User.updateOne(
      { _id: user._id, accountStatus: "pending", [`${alreadyVerifiedMethod}Verified`]: true },
      { $set: { verificationMethod: alreadyVerifiedMethod, accountStatus: "active" } }
    );
    if (activated.matchedCount !== 1) {
      const current = await User.findById(user._id).select("accountStatus");
      if (current?.accountStatus === "suspended") {
        return res.status(403).json({ message: "This account is suspended. Contact support for help." });
      }
      if (current?.accountStatus !== "active") {
        return res.status(403).json({ message: "Verify your selected contact method before signing in." });
      }
    }
    user.accountStatus = "active";
    user.verificationMethod = alreadyVerifiedMethod;
  }
  return res.json(authResponse(user));
}

export async function getProfile(req, res) {
  const user = await User.findById(req.user.id)
    .select("name email phone emailVerified phoneVerified accountStatus createdAt");
  if (!user) return res.status(404).json({ message: "User profile not found." });
  return res.json({ user: profileResponse(user) });
}

export async function updateProfile(req, res) {
  const name = normalizeName(req.body?.name);
  if (!name || name.length > 80) {
    return res.status(400).json({ message: "Enter a valid name." });
  }
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { $set: { name } },
    { new: true, runValidators: true }
  ).select("name email phone emailVerified phoneVerified accountStatus createdAt");
  if (!user) return res.status(404).json({ message: "User profile not found." });
  return res.json({ user: profileResponse(user) });
}

export async function changePassword(req, res) {
  const currentPassword = req.body?.currentPassword;
  const newPassword = req.body?.newPassword;
  if (typeof currentPassword !== "string" || !currentPassword) {
    return res.status(400).json({ message: "Enter your current password." });
  }
  if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ message: "New password must be between 8 and 128 characters." });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ message: "Choose a new password different from your current one." });
  }

  const user = await User.findById(req.user.id).select("+passwordHash name email sessionVersion");
  if (!user) return res.status(404).json({ message: "User profile not found." });
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    return res.status(400).json({ message: "Your current password is incorrect." });
  }

  await PasswordResetToken.deleteMany({ userId: user._id });
  const passwordHash = await bcrypt.hash(newPassword, 12);
  const updatedUser = await User.findOneAndUpdate(
    { _id: user._id, passwordHash: user.passwordHash },
    { $set: { passwordHash }, $inc: { sessionVersion: 1 } },
    { new: true, runValidators: true }
  ).select("name email sessionVersion");
  if (!updatedUser) {
    return res.status(409).json({ message: "Your password was changed in another session. Sign in again." });
  }
  req.app.get("io")?.in(`user:${user._id}`).disconnectSockets(true);
  return res.json(authResponse(updatedUser));
}

export async function requestContactChange(req, res) {
  const result = await requestContactChangeService(req.user.id, req.body?.channel, req.body?.value);
  return res.json({
    message: "Verification code sent.",
    expiresAt: result.expiresAt,
    resendAfter: result.resendAfter,
  });
}

export async function verifyContactChange(req, res) {
  const user = await verifyContactChangeService(req.user.id, req.body?.channel, req.body?.otp);
  return res.json({ message: "Contact details updated.", user: profileResponse(user) });
}

const passwordResetLifetimeMinutes = 15;
const passwordResetResponse = {
  message: "If an active account with that email exists, password reset instructions will be sent.",
};

export async function forgotPassword(req, res) {
  const email = normalizeEmail(req.body?.email);
  if (!isValidEmail(email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }

  const user = await User.findOne({
    email,
    emailVerified: true,
    accountStatus: "active",
  }).select("_id email name");
  if (user) {
    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const expiresAt = new Date(Date.now() + passwordResetLifetimeMinutes * 60_000);
    try {
      await PasswordResetToken.findOneAndUpdate(
        { userId: user._id },
        {
          $set: { tokenHash, expiresAt },
          $setOnInsert: { userId: user._id },
        },
        { upsert: true, setDefaultsOnInsert: true }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      await PasswordResetToken.updateOne(
        { userId: user._id },
        {
          $set: { tokenHash, expiresAt },
          $setOnInsert: { userId: user._id },
        },
        { upsert: true }
      );
    }
    try {
      await sendPasswordResetEmail(user.email, user.name, token, passwordResetLifetimeMinutes);
    } catch (error) {
      console.error(
        "Password reset email delivery failed:",
        error.code || "provider-error"
      );
    }
  }
  return res.status(202).json(passwordResetResponse);
}

export async function resetPassword(req, res) {
  const token = req.body?.token;
  const password = req.body?.password;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
    return res.status(400).json({ message: "Enter a valid password reset link." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return res.status(400).json({ message: "Password must be between 8 and 128 characters." });
  }

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const resetRecord = await PasswordResetToken.findOneAndDelete({
    tokenHash,
    expiresAt: { $gt: new Date() },
  });
  if (!resetRecord) {
    return res.status(410).json({ message: "This password reset link is invalid or has expired." });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const updated = await User.updateOne(
    { _id: resetRecord.userId, accountStatus: "active" },
    { $set: { passwordHash }, $inc: { sessionVersion: 1 } }
  );
  if (updated.matchedCount !== 1) {
    return res.status(410).json({ message: "This password reset link is invalid or has expired." });
  }
  await PasswordResetToken.deleteMany({ userId: resetRecord.userId });
  req.app.get("io")?.in(`user:${resetRecord.userId}`).disconnectSockets(true);
  return res.json({ message: "Your password has been reset. Please sign in with your new password." });
}

export async function sendOtp(req, res) {
  const user = await selectVerificationMethod(req.user.id, req.body.channel);
  if (user.accountStatus === "active") {
    return res.json(await getVerificationStatus(req.user.id));
  }
  const result = await issueOtp(req.user.id, req.body.channel);
  return res.json({ message: "Verification code sent.", resendAfter: result.resendAfter });
}

export async function resendOtp(req, res) {
  const result = await issueOtp(req.user.id, req.body.channel);
  return res.json({ message: "Verification code sent.", resendAfter: result.resendAfter });
}

export async function verifyOtpController(req, res) {
  const status = await verifyOtp(req.user.id, req.body.channel, req.body.otp);
  return res.json(status);
}

export async function verificationStatus(req, res) {
  const status = await getVerificationStatus(req.user.id);
  return res.json(status);
}
