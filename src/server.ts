import { createApp } from "./app";
import { env } from "./config/env";
import { initOracle } from "./config/oracle";

async function bootstrap(): Promise<void> {
  await initOracle();

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[startup] API listening on port ${env.PORT}`);
  });
}

bootstrap().catch((error) => {
  console.error("[startup] failed", error);
  process.exit(1);
});
