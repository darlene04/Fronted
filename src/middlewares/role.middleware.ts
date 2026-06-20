import { NextFunction, Response } from "express";
import { AuthenticatedRequest, UserRole } from "../types";
import { AppError } from "./error.middleware";

export function roleMiddleware(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new AppError("Unauthorized", 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError("Forbidden", 403));
    }

    next();
  };
}
