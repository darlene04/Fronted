import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { authMiddleware } from "../middlewares/auth.middleware";
import { roleMiddleware } from "../middlewares/role.middleware";
import { offerController } from "../controllers/offer.controller";

const uploadDir = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({ dest: uploadDir });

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

router.get("/offers", (req, res, next) => {
  offerController.list(req, res).catch(next);
});

router.get("/offers/:offerId", (req, res, next) => {
  offerController.getById(req, res).catch(next);
});

export default router;
