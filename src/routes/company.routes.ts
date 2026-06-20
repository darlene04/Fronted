import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { roleMiddleware } from "../middlewares/role.middleware";
import { companyController } from "../controllers/company.controller";

const router = Router();

router.get("/offers/:offerId/applications", authMiddleware, roleMiddleware("COMPANY"), (req, res, next) => {
  companyController.listOfferApplications(req, res).catch(next);
});

router.get("/offers/:offerId/ranking", authMiddleware, roleMiddleware("COMPANY"), (req, res, next) => {
  companyController.getPrivateRanking(req, res).catch(next);
});

export default router;
