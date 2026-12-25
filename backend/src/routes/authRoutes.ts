
import { Router } from "express";

import {
  signup,
  login,
  getProfile
} from "../controllers/authController";

import { authenticateToken } from "../middleware/authMiddleware";

const router = Router();

router.post("/signup", signup);
router.post("/login", login);
router.get("/me", authenticateToken, getProfile);

export default router;
