import fs from "node:fs/promises";
import path from "node:path";
import { v4 as uuidv4 } from "uuid";
import objectStorage from "oci-objectstorage";
import { env } from "../config/env";
import { getOciProvider } from "../config/oci";
import { AppError } from "../middlewares/error.middleware";

class ObjectStorageService {
  private async ensureLocalDir(): Promise<string> {
    const dir = path.resolve(process.cwd(), env.LOCAL_UPLOAD_DIR);
    await fs.mkdir(dir, { recursive: true });
    return dir;
  }

  async uploadFile(params: {
    localFilePath: string;
    originalName: string;
  }): Promise<string> {
    const key = `${Date.now()}-${uuidv4()}-${params.originalName.replace(/\s+/g, "-")}`;

    if (env.STORAGE_DRIVER === "local") {
      const dir = await this.ensureLocalDir();
      const destination = path.join(dir, key);
      await fs.copyFile(params.localFilePath, destination);
      return destination;
    }

    if (!env.OCI_OBJECT_STORAGE_NAMESPACE || !env.OCI_OBJECT_STORAGE_BUCKET) {
      throw new AppError("OCI Object Storage is not configured", 500);
    }

    const client = new objectStorage.ObjectStorageClient({
      authenticationDetailsProvider: getOciProvider()
    });

    const content = await fs.readFile(params.localFilePath);
    await client.putObject({
      namespaceName: env.OCI_OBJECT_STORAGE_NAMESPACE,
      bucketName: env.OCI_OBJECT_STORAGE_BUCKET,
      objectName: key,
      putObjectBody: content
    });

    return `oci://${env.OCI_OBJECT_STORAGE_BUCKET}/${key}`;
  }

  async readText(fileUrl: string): Promise<string> {
    if (fileUrl.startsWith("oci://")) {
      if (!env.OCI_OBJECT_STORAGE_NAMESPACE) {
        throw new AppError("OCI Object Storage namespace is missing", 500);
      }

      const [, bucket, ...rest] = fileUrl.replace("oci://", "").split("/");
      const objectName = rest.join("/");

      const client = new objectStorage.ObjectStorageClient({
        authenticationDetailsProvider: getOciProvider()
      });

      const response = await client.getObject({
        namespaceName: env.OCI_OBJECT_STORAGE_NAMESPACE,
        bucketName: bucket,
        objectName
      });

      const chunks: Buffer[] = [];
      const stream = response.value;

      if (!stream) {
        return "";
      }

      for await (const chunk of stream as AsyncIterable<Buffer>) {
        chunks.push(Buffer.from(chunk));
      }

      return Buffer.concat(chunks).toString("utf8");
    }

    return fs.readFile(fileUrl, "utf8");
  }
}

export const objectStorageService = new ObjectStorageService();
