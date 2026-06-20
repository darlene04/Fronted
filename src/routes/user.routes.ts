import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { AuthenticatedRequest } from "../types";

const router = Router();

router.get("/me", authMiddleware, (req: AuthenticatedRequest, res) => {
  res.json(req.user);
});

export default router;
