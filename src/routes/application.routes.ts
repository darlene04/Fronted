import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { authMiddleware } from "../middlewares/auth.middleware";
import { AppError } from "../middlewares/error.middleware";
import { roleMiddleware } from "../middlewares/role.middleware";
import { applicationController } from "../controllers/application.controller";

const uploadDir = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const allowedUploadTypes = new Set(["application/pdf", "text/plain"]);

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!allowedUploadTypes.has(file.mimetype)) {
      cb(new AppError("Only PDF or text files are allowed", 400));
      return;
    }
    cb(null, true);
  }
});

const router = Router();

router.post(
  "/",
  authMiddleware,
  roleMiddleware("STUDENT"),
  upload.fields([
    { name: "cvFile", maxCount: 1 },
    { name: "jobFile", maxCount: 1 }
  ]),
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
