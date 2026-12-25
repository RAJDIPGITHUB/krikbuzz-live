
import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";

import { prisma } from "../config/database";

const signupSchema = z.object({
  name: z.string().trim().min(2).max(50),
  email: z.string().trim().email().max(255),
  password: z.string()
    .min(8)
    .max(72)
    .regex(/[A-Z]/, "Password must contain an uppercase letter.")
    .regex(/[a-z]/, "Password must contain a lowercase letter.")
    .regex(/[0-9]/, "Password must contain a number.")
    .regex(/[^A-Za-z0-9\s]/, "Password must contain a special character.")
});

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(72)
});

function createToken(userId: string, role: "FAN" | "ADMIN") {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters.");
  }

  const expiresIn = process.env.JWT_EXPIRES_IN || "7d";

  return jwt.sign(
    { role },
    secret,
    {
      subject: userId,
      expiresIn: expiresIn as jwt.SignOptions["expiresIn"]
    }
  );
}

export async function signup(req: Request, res: Response) {
  try {
    const parsed = signupSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid signup details.",
        details: parsed.error.flatten()
      });
      return;
    }

    const { name, email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail }
    });

    if (existingUser) {
      res.status(409).json({
        error: "An account with this email already exists."
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash
        // Role is intentionally omitted. Prisma defaults to FAN.
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true
      }
    });

    const token = createToken(user.id, user.role);

    res.status(201).json({
      token,
      user
    });

  } catch (error) {
    console.error("Signup error:", error);

    // Handles two simultaneous signup attempts for the same email.
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      res.status(409).json({
        error: "An account with this email already exists."
      });
      return;
    }

    res.status(500).json({
      error: "Unable to create account."
    });
  }
}

export async function login(req: Request, res: Response) {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid login details.",
        details: parsed.error.flatten()
      });
      return;
    }

    const { email, password } = parsed.data;

    const user = await prisma.user.findUnique({
      where: {
        email: email.toLowerCase()
      }
    });

    if (!user) {
      res.status(401).json({
        error: "Invalid email or password."
      });
      return;
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatches) {
      res.status(401).json({
        error: "Invalid email or password."
      });
      return;
    }

    const token = createToken(user.id, user.role);

    res.status(200).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt
      }
    });

  } catch (error) {
    console.error("Login error:", error);

    res.status(500).json({
      error: "Unable to log in."
    });
  }
}

export async function getProfile(req: Request, res: Response) {
  try {
    if (!req.user) {
      res.status(401).json({
        error: "Authentication required."
      });
      return;
    }

    const user = await prisma.user.findUnique({
      where: {
        id: req.user.userId
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true
      }
    });

    if (!user) {
      res.status(401).json({
        error: "User account not found."
      });
      return;
    }

    res.status(200).json({ user });

  } catch (error) {
    console.error("Profile error:", error);

    res.status(500).json({
      error: "Unable to retrieve profile."
    });
  }
}
