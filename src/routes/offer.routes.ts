import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { authMiddleware } from "../middlewares/auth.middleware";
import { AppError } from "../middlewares/error.middleware";
import { roleMiddleware } from "../middlewares/role.middleware";
import { offerController } from "../controllers/offer.controller";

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
  "/offers",
  authMiddleware,
  roleMiddleware("COMPANY"),
  upload.single("file"),
  (req, res, next) => {
    offerController.create(req, res).catch(next);
  }
);

router.get("/offers", authMiddleware, (req, res, next) => {
  offerController.list(req, res).catch(next);
});

router.get("/offers/:offerId", (req, res, next) => {
  offerController.getById(req, res).catch(next);
});

export default router;
