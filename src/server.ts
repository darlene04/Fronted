import { createApp } from "./app";
import { env } from "./config/env";
import { initOracle } from "./config/oracle";
import { processOneMessage } from "./functions/processApplication.function";

let embeddedWorkerStarted = false;

function startEmbeddedWorker(): void {
  if (embeddedWorkerStarted) {
    return;
  }

  embeddedWorkerStarted = true;
  console.log("[embedded-worker] enabled for local queue processing");

  const tick = async () => {
    try {
      let processed = 0;

      while (await processOneMessage()) {
        processed += 1;
        if (processed >= 25) {
          break;
        }
      }
    } catch (error) {
      console.error("[embedded-worker] failed", error);
    } finally {
      setTimeout(tick, env.FUNCTION_POLL_INTERVAL_MS);
    }
  };

  void tick();
}

async function bootstrap(): Promise<void> {
  await initOracle();

  const app = createApp();
  app.listen(env.PORT, () => {
    console.log(`[startup] API listening on port ${env.PORT}`);
  });

  if (env.QUEUE_DRIVER === "local" && env.EMBEDDED_WORKER_ENABLED) {
    startEmbeddedWorker();
  }
}

bootstrap().catch((error) => {
  console.error("[startup] failed", error);
  process.exit(1);
});
