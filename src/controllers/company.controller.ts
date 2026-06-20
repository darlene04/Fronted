import { Response } from "express";
import { AuthenticatedRequest } from "../types";
import { applicationService } from "../services/application.service";
import { AppError } from "../middlewares/error.middleware";

class CompanyController {
  async listOfferApplications(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const applications = await applicationService.getOfferApplicationsForCompany(
      Number(req.params.offerId),
      req.user.id
    );

    res.json(applications);
  }

  async getPrivateRanking(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const ranking = await applicationService.getPrivateRanking(
      Number(req.params.offerId),
      req.user.id
    );

    res.json(ranking);
  }
}

export const companyController = new CompanyController();
