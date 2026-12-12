import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import User from "../models/User.js";

export function verifyToken(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof payload.sub !== "string" ||
        (payload.tokenUse !== undefined && payload.tokenUse !== "access") ||
        (payload.sessionVersion !== undefined &&
          (!Number.isSafeInteger(payload.sessionVersion) || payload.sessionVersion < 0))) {
      throw new Error("Token is not an access token.");
    }
    return { id: payload.sub, sessionVersion: payload.sessionVersion || 0 };
  } catch {
    throw new Error("Invalid authentication token.");
  }
}

export function verifyOtpToken(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof payload.sub !== "string" || payload.tokenUse !== "otp-verification") {
      throw new Error("Token is not an OTP verification token.");
    }
    return { id: payload.sub };
  } catch {
    throw new Error("Invalid or expired verification session.");
  }
}

function getBearerToken(req) {
  const authorization = req.get("authorization") || "";
  const [scheme, token, ...extra] = authorization.split(" ");
  return scheme === "Bearer" && token && !extra.length ? token : null;
}

export function requireAuth(req, res, next) {
  const token = getBearerToken(req);
  if (!token) return res.status(401).json({ message: "Please sign in to continue." });
  let principal;
  try {
    principal = verifyToken(token);
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
  if (!mongoose.isValidObjectId(principal.id)) {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
  return User.findById(principal.id).select("accountStatus sessionVersion").then((user) => {
    if (!user) return res.status(401).json({ message: "Your session has expired. Please sign in again." });
    if (principal.sessionVersion !== (user.sessionVersion || 0)) {
      return res.status(401).json({ message: "Your session has expired. Please sign in again." });
    }
    if (user.accountStatus === "suspended") {
      return res.status(403).json({ message: "This account is suspended. Contact support for help." });
    }
    if (user.accountStatus !== "active") {
      return res.status(403).json({ message: "Verify your selected contact method before continuing." });
    }
    req.user = principal;
    return next();
  }).catch(next);
}

export function optionalAuth(req, res, next) {
  const authorization = req.get("authorization");
  if (!authorization) return next();
  const token = getBearerToken(req);
  if (!token) return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  let principal;
  try {
    principal = verifyToken(token);
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
  if (!mongoose.isValidObjectId(principal.id)) {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
  return User.findById(principal.id).select("accountStatus sessionVersion").then((user) => {
    if (!user) return res.status(401).json({ message: "Your session has expired. Please sign in again." });
    if (principal.sessionVersion !== (user.sessionVersion || 0)) {
      return res.status(401).json({ message: "Your session has expired. Please sign in again." });
    }
    if (user.accountStatus !== "active") {
      return res.status(403).json({ message: "Verify your selected contact method before continuing." });
    }
    req.user = principal;
    return next();
  }).catch(next);
}

export function requireOtpVerification(req, res, next) {
  const token = getBearerToken(req);
  if (!token) return res.status(401).json({ message: "Continue from your registration verification page." });
  try {
    req.user = verifyOtpToken(token);
    return next();
  } catch {
    return res.status(401).json({ message: "Your verification session expired. Please register again." });
  }
}
