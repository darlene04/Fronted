import { NextFunction, Response } from "express";
import { verifyToken } from "../utils/jwt";
import { AuthenticatedRequest } from "../types";
import { AppError } from "./error.middleware";
import { userService } from "../services/user.service";

export async function authMiddleware(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      return next(new AppError("Unauthorized", 401));
    }

    const token = authorization.replace("Bearer ", "");
    const payload = verifyToken(token);
    const user = await userService.getById(payload.sub);

    if (!user) {
      return next(new AppError("Unauthorized", 401));
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name
    };

    next();
  } catch (error) {
    next(error);
  }
}
