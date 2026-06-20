import oracledb from "oracledb";
import { env } from "../config/env";
import { initOracle, executeQuery } from "../config/oracle";
import { applicationService } from "../services/application.service";
import { llmService } from "../services/llm.service";
import { objectStorageService } from "../services/objectStorage.service";
import { offerService } from "../services/offer.service";
import { queueService } from "../services/queue.service";
import { AppError } from "../middlewares/error.middleware";

async function resolveOfferText(offerId: number): Promise<string> {
  const offer = await offerService.getById(offerId);
  if (!offer) {
    throw new AppError("Offer not found", 404);
  }

  if (offer.descriptionText?.trim()) {
    return offer.descriptionText;
  }

  if (offer.fileUrl) {
    return objectStorageService.readText(offer.fileUrl);
  }

  throw new AppError("Offer content is empty", 400);
}

async function resolveCvText(applicationId: number): Promise<string> {
  const result = await executeQuery<any>(
    `SELECT CV_TEXT, CV_FILE_URL
     FROM APPLICATIONS
     WHERE ID = :applicationId`,
    { applicationId },
    { outFormat: oracledb.OUT_FORMAT_OBJECT }
  );

  const row = result.rows?.[0];
  if (!row) {
    throw new AppError("Application not found", 404);
  }

  if (row.CV_TEXT?.trim()) {
    return row.CV_TEXT;
  }

  if (row.CV_FILE_URL) {
    return objectStorageService.readText(row.CV_FILE_URL);
  }

  throw new AppError("CV content is empty", 400);
}

export async function processOneMessage(): Promise<boolean> {
  const message = await queueService.pull();
  if (!message) {
    return false;
  }

  const { applicationId, eventId } = message.body;

  try {
    const application = await applicationService.getById(applicationId);
    if (!application) {
      throw new AppError("Application not found", 404);
    }

    await applicationService.markProcessing(applicationId, eventId);

    const [cvText, offerText] = await Promise.all([
      resolveCvText(applicationId),
      resolveOfferText(application.offerId)
    ]);

    const analysis = await llmService.analyze({ cvText, offerText });

    await applicationService.completeProcessing({
      applicationId,
      eventId,
      analysis: analysis.parsed,
      rawResponse: analysis.rawResponse
    });

    await queueService.ack(message.receipt);
    console.log(`[worker] application ${applicationId} completed`);
    return true;
  } catch (error) {
    console.error(`[worker] application ${applicationId} failed`, error);
    await applicationService.failProcessing(eventId, applicationId, String(error));
    await queueService.ack(message.receipt);
    return true;
  }
}

export async function handler(): Promise<{ processed: boolean }> {
  await initOracle();
  const processed = await processOneMessage();
  return { processed };
}

async function loop(): Promise<void> {
  await initOracle();
  console.log("[worker] polling started");

  while (true) {
    const processed = await processOneMessage();
    if (!processed) {
      await new Promise((resolve) => setTimeout(resolve, env.FUNCTION_POLL_INTERVAL_MS));
    }
  }
}

if (require.main === module) {
  loop().catch((error) => {
    console.error("[worker] fatal", error);
    process.exit(1);
  });
}
