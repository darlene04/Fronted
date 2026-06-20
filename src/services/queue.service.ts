import fs from "node:fs/promises";
import path from "node:path";
import queue from "oci-queue";
import { env } from "../config/env";
import { getOciProvider } from "../config/oci";
import { AppError } from "../middlewares/error.middleware";
import { QueueMessageBody } from "../types";

interface PulledMessage {
  receipt: string;
  body: QueueMessageBody;
}

class QueueService {
  private localQueuePath(): string {
    return path.resolve(process.cwd(), "uploads", "local-queue.json");
  }

  private async readLocalQueue(): Promise<Array<{ receipt: string; body: QueueMessageBody }>> {
    const filePath = this.localQueuePath();
    try {
      const content = await fs.readFile(filePath, "utf8");
      return JSON.parse(content) as Array<{ receipt: string; body: QueueMessageBody }>;
    } catch {
      return [];
    }
  }

  private async writeLocalQueue(queueItems: Array<{ receipt: string; body: QueueMessageBody }>): Promise<void> {
    const filePath = this.localQueuePath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(queueItems, null, 2), "utf8");
  }

  async enqueue(body: QueueMessageBody): Promise<void> {
    if (env.QUEUE_DRIVER === "local") {
      const queueItems = await this.readLocalQueue();
      queueItems.push({
        receipt: `${Date.now()}-${body.eventId}`,
        body
      });
      await this.writeLocalQueue(queueItems);
      return;
    }

    if (!env.OCI_QUEUE_ID || !env.OCI_QUEUE_ENDPOINT) {
      throw new AppError("OCI Queue is not configured", 500);
    }

    const client = new queue.QueueClient({
      authenticationDetailsProvider: getOciProvider()
    });
    client.endpoint = env.OCI_QUEUE_ENDPOINT;

    await client.putMessages({
      queueId: env.OCI_QUEUE_ID,
      putMessagesDetails: {
        messages: [
          {
            content: Buffer.from(JSON.stringify(body)).toString("base64")
          }
        ]
      }
    });
  }

  async pull(): Promise<PulledMessage | null> {
    if (env.QUEUE_DRIVER === "local") {
      const queueItems = await this.readLocalQueue();
      const next = queueItems.shift() ?? null;
      await this.writeLocalQueue(queueItems);
      return next;
    }

    if (!env.OCI_QUEUE_ID || !env.OCI_QUEUE_ENDPOINT) {
      throw new AppError("OCI Queue is not configured", 500);
    }

    const client = new queue.QueueClient({
      authenticationDetailsProvider: getOciProvider()
    });
    client.endpoint = env.OCI_QUEUE_ENDPOINT;

    const response = await client.getMessages({
      queueId: env.OCI_QUEUE_ID,
      timeoutInSeconds: 2,
      limit: 1
    });

    const message = response.getMessages?.messages?.[0];
    if (!message?.content || !message.receipt) {
      return null;
    }

    return {
      receipt: message.receipt,
      body: JSON.parse(Buffer.from(message.content, "base64").toString("utf8")) as QueueMessageBody
    };
  }

  async ack(receipt: string): Promise<void> {
    if (env.QUEUE_DRIVER === "local") {
      return;
    }

    if (!env.OCI_QUEUE_ID || !env.OCI_QUEUE_ENDPOINT) {
      throw new AppError("OCI Queue is not configured", 500);
    }

    const client = new queue.QueueClient({
      authenticationDetailsProvider: getOciProvider()
    });
    client.endpoint = env.OCI_QUEUE_ENDPOINT;

    await client.deleteMessage({
      queueId: env.OCI_QUEUE_ID,
      messageReceipt: receipt
    });
  }
}

export const queueService = new QueueService();
