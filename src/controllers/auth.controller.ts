import { Request, Response } from "express";
import { z } from "zod";
import { authService } from "../services/auth.service";

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(["STUDENT", "COMPANY"])
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8)
});

class AuthController {
  async register(req: Request, res: Response): Promise<void> {
    const input = registerSchema.parse(req.body);
    const result = await authService.register(input);
    res.status(201).json(result);
  }

  async login(req: Request, res: Response): Promise<void> {
    const input = loginSchema.parse(req.body);
    const result = await authService.login(input.email, input.password);
    res.json(result);
  }
}

export const authController = new AuthController();
