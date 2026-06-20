import fs from "node:fs/promises";
import { Request, Response } from "express";
import { z } from "zod";
import { offerService } from "../services/offer.service";
import { objectStorageService } from "../services/objectStorage.service";
import { parseUploadedFile } from "../utils/fileParser";
import { AuthenticatedRequest } from "../types";
import { AppError } from "../middlewares/error.middleware";

const createOfferSchema = z.object({
  title: z.string().min(3),
  descriptionText: z.string().min(10).optional(),
  status: z.enum(["OPEN", "CLOSED"]).optional()
});

class OfferController {
  async create(req: AuthenticatedRequest, res: Response): Promise<void> {
    if (!req.user) {
      throw new AppError("Unauthorized", 401);
    }

    const body = createOfferSchema.parse(req.body);
    let fileUrl: string | null = null;
    let descriptionText = body.descriptionText ?? null;

    try {
      if (req.file) {
        fileUrl = await objectStorageService.uploadFile({
          localFilePath: req.file.path,
          originalName: req.file.originalname
        });

        if (!descriptionText) {
          descriptionText = await parseUploadedFile(req.file.path, req.file.mimetype);
        }
      }

      const result = await offerService.create({
        companyId: req.user.id,
        title: body.title,
        descriptionText,
        fileUrl,
        status: body.status ?? "OPEN"
      });

      res.status(201).json(result);
    } finally {
      if (req.file) {
        await fs.unlink(req.file.path).catch(() => undefined);
      }
    }
  }

  async list(req: Request, res: Response): Promise<void> {
    const authReq = req as AuthenticatedRequest;
    if (!authReq.user) {
      throw new AppError("Unauthorized", 401);
    }

    const offers = await offerService.listForUser(authReq.user.id, authReq.user.role);
    res.json(offers);
  }

  async getById(req: Request, res: Response): Promise<void> {
    const offer = await offerService.getById(Number(req.params.offerId));
    if (!offer) {
      throw new AppError("Offer not found", 404);
    }
    res.json(offer);
  }
}

export const offerController = new OfferController();
