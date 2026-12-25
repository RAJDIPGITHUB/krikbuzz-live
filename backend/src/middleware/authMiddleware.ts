
import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthUser {
  userId: string;
  role: "FAN" | "ADMIN";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  }

  return secret;
}

export function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    res.status(401).json({
      error: "Authentication required."
    });
    return;
  }

  const token = authorization.split(" ")[1];

  try {
    const payload = jwt.verify(token, getJwtSecret()) as jwt.JwtPayload;

    if (
      typeof payload.sub !== "string" ||
      (payload.role !== "FAN" && payload.role !== "ADMIN")
    ) {
      res.status(401).json({
        error: "Invalid authentication token."
      });
      return;
    }

    req.user = {
      userId: payload.sub,
      role: payload.role
    };

    next();

  } catch {
    res.status(401).json({
      error: "Invalid or expired token."
    });
  }
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.user) {
    res.status(401).json({
      error: "Authentication required."
    });
    return;
  }

  if (req.user.role !== "ADMIN") {
    res.status(403).json({
      error: "Administrator access required."
    });
    return;
  }

  next();
}
