import { Router } from "express";
import { authController } from "../controllers/auth.controller";

const router = Router();

router.post("/register", (req, res, next) => {
  authController.register(req, res).catch(next);
});

router.post("/login", (req, res, next) => {
  authController.login(req, res).catch(next);
});

export default router;
