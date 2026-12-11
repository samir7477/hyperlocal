import jwt from "jsonwebtoken";

export function verifyToken(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (typeof payload.sub !== "string") throw new Error("Token subject is missing.");
    return { id: payload.sub };
  } catch {
    throw new Error("Invalid authentication token.");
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
  try {
    req.user = verifyToken(token);
    return next();
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
}

export function optionalAuth(req, res, next) {
  const authorization = req.get("authorization");
  if (!authorization) return next();
  const token = getBearerToken(req);
  if (!token) return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  try {
    req.user = verifyToken(token);
    return next();
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please sign in again." });
  }
}
