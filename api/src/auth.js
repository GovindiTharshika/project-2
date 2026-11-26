import jwt from "jsonwebtoken";

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
  throw new Error("JWT_SECRET must be set to at least 32 characters");
}

export function createToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: "8h", issuer: "employee-service-requests" });
}

export function requireAuth(req, res, next) {
  const authorization = req.get("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentication required" });
  }
  try {
    const payload = jwt.verify(authorization.slice(7), secret, { issuer: "employee-service-requests" });
    req.auth = { id: payload.sub, role: payload.role };
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" });
  }
}

export function requireStaff(req, res, next) {
  if (req.auth.role !== "agent" && req.auth.role !== "admin") {
    return res.status(403).json({ error: "Agent or administrator access required" });
  }
  return next();
}
