import { Response } from "express";
import { z } from "zod";
import { applicationService } from "../services/application.service";
import { AuthenticatedRequest } from "../types";
import { AppError } from "../middlewares/error.middleware";
import { objectStorageService } from "../services/objectStorage.service";
import { parseUploadedFile } from "../utils/fileParser";

const createApplicationSchema = z.object({
  offerId: z.coerce.number().int().positive(),
  cvText: z.string().min(10).optional()
});

class ApplicationController {
  async create(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const input = createApplicationSchema.parse(req.body);
    let cvText = input.cvText ?? null;
    let cvFileUrl: string | null = null;

    if (req.file) {
      cvFileUrl = await objectStorageService.uploadFile({
        localFilePath: req.file.path,
        originalName: req.file.originalname
      });

      if (!cvText) {
        cvText = await parseUploadedFile(req.file.path, req.file.mimetype);
      }
    }

    if (!cvText && !cvFileUrl) {
      throw new AppError("CV text or CV file is required", 400);
    }

    const result = await applicationService.create({
      studentId: req.user.id,
      offerId: input.offerId,
      cvText,
      cvFileUrl
    });

    res.status(201).json({
      message: "Application created and queued for AI analysis",
      ...result
    });
  }

  async listMine(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }
    const applications = await applicationService.listMine(req.user.id);
    res.json(applications);
  }

  async getStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const application = await applicationService.getStatus(
      Number(req.params.applicationId),
      req.user.id,
      req.user.role
    );

    res.json({
      applicationId: application.id,
      status: application.status,
      score: application.score
    });
  }

  async getResult(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const result = await applicationService.getResult(Number(req.params.applicationId), req.user.id);
    res.json(result);
  }
}

export const applicationController = new ApplicationController();
