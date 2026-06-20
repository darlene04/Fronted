import fs from "node:fs/promises";
import { Response } from "express";
import { z } from "zod";
import { applicationService } from "../services/application.service";
import { AuthenticatedRequest } from "../types";
import { AppError } from "../middlewares/error.middleware";
import { objectStorageService } from "../services/objectStorage.service";
import { parseUploadedFile } from "../utils/fileParser";

const createApplicationSchema = z.object({
  offerId: z.coerce.number().int().positive().optional(),
  opportunityTitle: z.string().min(3).optional(),
  cvText: z.string().min(10).optional(),
  jobText: z.string().min(10).optional()
});

class ApplicationController {
  async create(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const input = createApplicationSchema.parse(req.body);
    let cvText = input.cvText ?? null;
    let cvFileUrl: string | null = null;
    let jobText = input.jobText ?? null;
    let jobFileUrl: string | null = null;
    const files = req.files as
      | {
          cvFile?: Express.Multer.File[];
          jobFile?: Express.Multer.File[];
        }
      | undefined;
    const cvFile = files?.cvFile?.[0];
    const jobFile = files?.jobFile?.[0];

    try {
      if (cvFile) {
        cvFileUrl = await objectStorageService.uploadFile({
          localFilePath: cvFile.path,
          originalName: cvFile.originalname
        });

        if (!cvText) {
          cvText = await parseUploadedFile(cvFile.path, cvFile.mimetype);
        }
      }

      if (!cvText && !cvFileUrl) {
        throw new AppError("CV text or CV file is required", 400);
      }

      if (jobFile) {
        jobFileUrl = await objectStorageService.uploadFile({
          localFilePath: jobFile.path,
          originalName: jobFile.originalname
        });

        if (!jobText) {
          jobText = await parseUploadedFile(jobFile.path, jobFile.mimetype);
        }
      }

      const result = input.offerId
        ? await applicationService.create({
            studentId: req.user.id,
            offerId: input.offerId,
            cvText,
            cvFileUrl
          })
        : await applicationService.createPrivate({
            studentId: req.user.id,
            opportunityTitle: input.opportunityTitle ?? "Oportunidad privada",
            opportunityText: jobText,
            opportunityFileUrl: jobFileUrl,
            cvText,
            cvFileUrl
          });

      res.status(201).json({
        message: "Application created and queued for AI analysis",
        ...result
      });
    } finally {
      if (cvFile) {
        await fs.unlink(cvFile.path).catch(() => undefined);
      }
      if (jobFile) {
        await fs.unlink(jobFile.path).catch(() => undefined);
      }
    }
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
