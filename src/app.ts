import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.routes";
import userRoutes from "./routes/user.routes";
import offerRoutes from "./routes/offer.routes";
import applicationRoutes from "./routes/application.routes";
import companyRoutes from "./routes/company.routes";
import { errorMiddleware, notFoundMiddleware } from "./middlewares/error.middleware";
import { env } from "./config/env";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.CORS_ORIGIN === "*" ? true : env.CORS_ORIGIN.split(",")
    })
  );
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use((req, _res, next) => {
    console.log(`[request] ${req.method} ${req.originalUrl}`);
    next();
  });

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "CareerPath AI backend" });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/jobs", offerRoutes);
  app.use("/api/applications", applicationRoutes);
  app.use("/api/company", companyRoutes);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
