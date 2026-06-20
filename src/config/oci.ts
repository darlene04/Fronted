import fs from "node:fs";
import common from "oci-common";
import { env } from "./env";

let provider: common.SimpleAuthenticationDetailsProvider | null = null;

export function getOciProvider(): common.SimpleAuthenticationDetailsProvider {
  if (provider) {
    return provider;
  }

  if (
    !env.OCI_TENANCY_ID ||
    !env.OCI_USER_ID ||
    !env.OCI_FINGERPRINT ||
    !env.OCI_PRIVATE_KEY_PATH
  ) {
    throw new Error("OCI credentials are incomplete");
  }

  provider = new common.SimpleAuthenticationDetailsProvider(
    env.OCI_TENANCY_ID,
    env.OCI_USER_ID,
    env.OCI_FINGERPRINT,
    fs.readFileSync(env.OCI_PRIVATE_KEY_PATH, "utf8"),
    env.OCI_PRIVATE_KEY_PASSPHRASE ?? null,
    env.OCI_REGION as any
  );

  return provider;
}
