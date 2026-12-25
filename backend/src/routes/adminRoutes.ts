import { Router } from "express";

import {
  authenticateToken,
  requireAdmin
} from "../middleware/authMiddleware";

import {
  getFans,
  createFan,
  deleteFan
} from "../controllers/adminController";

const router = Router();

router.use(authenticateToken, requireAdmin);

router.get("/fans", getFans);
router.post("/fans", createFan);
router.delete("/fans/:id", deleteFan);

export default router;