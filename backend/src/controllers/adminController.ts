import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { prisma } from "../config/database";

const createFanSchema = z.object({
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

async function verifyCurrentAdmin(req: Request, res: Response) {
  if (!req.user) {
    res.status(401).json({ error: "Authentication required." });
    return false;
  }

  const admin = await prisma.user.findUnique({
    where: { id: req.user.userId },
    select: { id: true, role: true }
  });

  if (!admin || admin.role !== "ADMIN") {
    res.status(403).json({
      error: "Administrator access required."
    });
    return false;
  }

  return true;
}

export async function getFans(req: Request, res: Response) {
  try {
    if (!(await verifyCurrentAdmin(req, res))) return;

    const fans = await prisma.user.findMany({
      where: { role: "FAN" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true
      },
      orderBy: { createdAt: "desc" }
    });

    res.status(200).json({
      total: fans.length,
      fans
    });
  } catch (error) {
    console.error("Admin fan listing error:", error);
    res.status(500).json({
      error: "Unable to retrieve fan accounts."
    });
  }
}

export async function createFan(req: Request, res: Response) {
  try {
    if (!(await verifyCurrentAdmin(req, res))) return;

    const parsed = createFanSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid fan account details.",
        details: parsed.error.flatten()
      });
      return;
    }

    const { name, email, password } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true }
    });

    if (existingUser) {
      res.status(409).json({
        error: "An account with this email already exists."
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const fan = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash,
        role: "FAN"
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true
      }
    });

    res.status(201).json({
      message: "Fan account created successfully.",
      fan
    });
  } catch (error) {
    console.error("Admin fan creation error:", error);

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
      error: "Unable to create fan account."
    });
  }
}

export async function deleteFan(req: Request, res: Response) {
  try {
    if (!(await verifyCurrentAdmin(req, res))) return;

    const fanId = req.params.id;

    if (typeof fanId !== "string" || !fanId.trim()) {
      res.status(400).json({ error: "Invalid fan ID." });
      return;
    }

    const fan = await prisma.user.findUnique({
      where: { id: fanId },
      select: {
        id: true,
        role: true
      }
    });

    if (!fan) {
      res.status(404).json({
        error: "Fan account not found."
      });
      return;
    }

    if (fan.role !== "FAN") {
      res.status(403).json({
        error: "Administrator accounts cannot be deleted through fan management."
      });
      return;
    }

    await prisma.user.delete({
      where: { id: fanId }
    });

    res.status(200).json({
      message: "Fan account deleted successfully.",
      deletedFanId: fanId
    });
  } catch (error) {
    console.error("Admin fan deletion error:", error);
    res.status(500).json({
      error: "Unable to delete fan account."
    });
  }
}