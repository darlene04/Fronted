import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { authMiddleware } from "../middlewares/auth.middleware";
import { roleMiddleware } from "../middlewares/role.middleware";
import { applicationController } from "../controllers/application.controller";

const uploadDir = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({ dest: uploadDir });

const router = Router();

router.post(
  "/",
  authMiddleware,
  roleMiddleware("STUDENT"),
  upload.single("cvFile"),
  (req, res, next) => {
    applicationController.create(req, res).catch(next);
  }
);

router.get("/me", authMiddleware, roleMiddleware("STUDENT"), (req, res, next) => {
  applicationController.listMine(req, res).catch(next);
});

router.get("/:applicationId/status", authMiddleware, (req, res, next) => {
  applicationController.getStatus(req, res).catch(next);
});

router.get("/:applicationId/result", authMiddleware, roleMiddleware("STUDENT"), (req, res, next) => {
  applicationController.getResult(req, res).catch(next);
});

export default router;
