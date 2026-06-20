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

interface LocalQueueItem {
  receipt: string;
  body: QueueMessageBody;
  availableAt?: number;
}

class QueueService {
  private localQueuePath(): string {
    return path.resolve(process.cwd(), "uploads", "local-queue.json");
  }

  private async readLocalQueue(): Promise<LocalQueueItem[]> {
    const filePath = this.localQueuePath();
    try {
      const content = await fs.readFile(filePath, "utf8");
      return JSON.parse(content) as LocalQueueItem[];
    } catch {
      return [];
    }
  }

  private async writeLocalQueue(queueItems: LocalQueueItem[]): Promise<void> {
    const filePath = this.localQueuePath();
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(queueItems, null, 2), "utf8");
  }

  private createOciClient(): queue.QueueClient {
    const client = new queue.QueueClient({
      authenticationDetailsProvider: getOciProvider()
    });
    client.endpoint = env.OCI_QUEUE_ENDPOINT ?? "";
    return client;
  }

  async enqueue(body: QueueMessageBody, options: { delaySeconds?: number } = {}): Promise<void> {
    if (env.QUEUE_DRIVER === "local") {
      const queueItems = await this.readLocalQueue();
      queueItems.push({
        receipt: `${Date.now()}-${body.eventId}`,
        body,
        availableAt: Date.now() + (options.delaySeconds ?? 0) * 1000
      });
      await this.writeLocalQueue(queueItems);
      return;
    }

    if (!env.OCI_QUEUE_ID || !env.OCI_QUEUE_ENDPOINT) {
      throw new AppError("OCI Queue is not configured", 500);
    }

    const client = this.createOciClient();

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
      const now = Date.now();
      const nextIndex = queueItems.findIndex((item) => (item.availableAt ?? 0) <= now);
      const next = nextIndex >= 0 ? queueItems.splice(nextIndex, 1)[0] : null;
      await this.writeLocalQueue(queueItems);
      return next;
    }

    if (!env.OCI_QUEUE_ID || !env.OCI_QUEUE_ENDPOINT) {
      throw new AppError("OCI Queue is not configured", 500);
    }

    const client = this.createOciClient();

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

    const client = this.createOciClient();

    await client.deleteMessage({
      queueId: env.OCI_QUEUE_ID,
      messageReceipt: receipt
    });
  }

  async retryLater(message: PulledMessage, delaySeconds: number): Promise<void> {
    if (env.QUEUE_DRIVER === "local") {
      await this.enqueue(message.body, { delaySeconds });
      return;
    }

    if (!env.OCI_QUEUE_ID || !env.OCI_QUEUE_ENDPOINT) {
      throw new AppError("OCI Queue is not configured", 500);
    }

    const client = this.createOciClient();

    await client.updateMessage({
      queueId: env.OCI_QUEUE_ID,
      messageReceipt: message.receipt,
      updateMessageDetails: {
        visibilityInSeconds: delaySeconds
      }
    });
  }
}

export const queueService = new QueueService();
