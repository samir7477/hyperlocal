import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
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
