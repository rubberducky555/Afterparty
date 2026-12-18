// Full-access (`service_role`) client for route handlers (docs: backend-server-code.md, backend-keys.md).
// Requests are SigV4-signed with the environment's IAM role; there is no secret key.
// It bypasses RLS: check the caller before returning or changing anything.
import "server-only";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { fromNodeProviderChain } from "@aws-sdk/credential-providers";

let serverClient: ReturnType<typeof createClient> | undefined;

export function serverBackend() {
  if (!serverClient) {
    const url = process.env.AMPLIFY_BACKEND_URL;
    if (!url) throw new Error("AMPLIFY_BACKEND_URL is not set.");
    serverClient = createClient(url, { awsCredentialsProvider: fromNodeProviderChain() });
  }
  return serverClient;
}
