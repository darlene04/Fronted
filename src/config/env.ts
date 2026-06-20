import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().default("7d"),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_CONNECTION_STRING: z.string().min(1),
  DB_POOL_MIN: z.coerce.number().default(1),
  DB_POOL_MAX: z.coerce.number().default(10),
  DB_POOL_INCREMENT: z.coerce.number().default(1),
  LOCAL_UPLOAD_DIR: z.string().default("uploads"),
  STORAGE_DRIVER: z.enum(["local", "oci"]).default("local"),
  OCI_REGION: z.string().default("sa-saopaulo-1"),
  OCI_TENANCY_ID: z.string().optional(),
  OCI_USER_ID: z.string().optional(),
  OCI_FINGERPRINT: z.string().optional(),
  OCI_PRIVATE_KEY_PATH: z.string().optional(),
  OCI_PRIVATE_KEY_PASSPHRASE: z.string().optional(),
  OCI_OBJECT_STORAGE_NAMESPACE: z.string().optional(),
  OCI_OBJECT_STORAGE_BUCKET: z.string().optional(),
  QUEUE_DRIVER: z.enum(["local", "oci"]).default("local"),
  OCI_QUEUE_ID: z.string().optional(),
  OCI_QUEUE_ENDPOINT: z.string().optional(),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default("llama-3.3-70b-versatile"),
  GROQ_API_URL: z.string().url().default("https://api.groq.com/openai/v1/chat/completions"),
  GROQ_MAX_RETRIES: z.coerce.number().default(3),
  GROQ_INITIAL_BACKOFF_MS: z.coerce.number().default(1000),
  WORKER_MAX_RETRIES: z.coerce.number().default(3),
  WORKER_RETRY_DELAY_SECONDS: z.coerce.number().default(30),
  FUNCTION_POLL_INTERVAL_MS: z.coerce.number().default(3000),
  EMBEDDED_WORKER_ENABLED: z.coerce.boolean().default(true),
  CORS_ORIGIN: z.string().default("*")
});

export const env = envSchema.parse(process.env);
