/**
 * Cloudflare R2 presigned upload — S3-compatible API.
 * POST /api/storage/presign → { upload_url, public_url, key }
 * The frontend uploads directly to R2 (no proxy through our server).
 * Falls back to local /uploads/ if R2 is not configured.
 */
import { Router } from "express";
import { createHmac, createHash } from "crypto";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest } from "./_types.js";
import type { Response } from "express";

const presignLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  message: { error: "Too many upload requests" },
  standardHeaders: true, legacyHeaders: false,
});

// HMAC-SHA256 hex helper
function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}
function hmacHex(key: string | Buffer, data: string): string {
  return createHmac("sha256", key).update(data).digest("hex");
}
function sha256Hex(data: string): string {
  return createHash("sha256").update(data).digest("hex");
}

function buildPresignedUrl(params: {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  key: string;
  contentType: string;
  expiresIn: number; // seconds
}): string {
  const { accountId, bucket, accessKeyId, secretAccessKey, key, contentType, expiresIn } = params;
  const endpoint = `${accountId}.r2.cloudflarestorage.com`;
  const region = "auto";
  const service = "s3";

  const now = new Date();
  const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, ""); // YYYYMMDD
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "").slice(0, 15) + "Z"; // YYYYMMDDTHHmmssZ

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const credential = `${accessKeyId}/${credentialScope}`;

  const canonicalQueryString = [
    `X-Amz-Algorithm=AWS4-HMAC-SHA256`,
    `X-Amz-Credential=${encodeURIComponent(credential)}`,
    `X-Amz-Date=${amzDate}`,
    `X-Amz-Expires=${expiresIn}`,
    `X-Amz-SignedHeaders=content-type%3Bhost`,
    `x-amz-checksum-algorithm=SHA256`,
  ].sort().join("&");

  const canonicalHeaders = `content-type:${contentType}\nhost:${endpoint}\n`;
  const signedHeaders = "content-type;host";
  const canonicalRequest = [
    "PUT",
    `/${bucket}/${key}`,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = hmac(
    hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), region), service),
    "aws4_request",
  );
  const signature = hmacHex(signingKey, stringToSign);

  return `https://${endpoint}/${bucket}/${key}?${canonicalQueryString}&X-Amz-Signature=${signature}`;
}

const ALLOWED_TYPES: Record<string, string> = {
  glb: "model/gltf-binary",
  gltf: "model/gltf+json",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function storageRouter(deps: RouteDeps) {
  const { authenticate, requirePermission, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = deps;
  const router = Router();

  const r2Ready = !!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET);

  /**
   * POST /api/storage/presign
   * Body: { filename: string, content_type?: string }
   * Returns: { upload_url, public_url, key, method: "r2" | "local" }
   * Requires auth (seller or admin).
   */
  router.post("/presign", presignLimiter, authenticate, (req: AuthRequest, res: Response) => {
    const user = req.user!;
    if (user.role !== "seller" && user.role !== "admin") {
      return res.status(403).json({ error: "Sellers only" });
    }

    const filename = String(req.body?.filename || "").trim();
    if (!filename || filename.length > 255) return res.status(400).json({ error: "filename required (max 255 chars)" });

    // Prevent path traversal — no dots-in-sequence or path separators
    if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
      return res.status(400).json({ error: "Invalid filename" });
    }

    const ext = filename.split(".").pop()?.toLowerCase() ?? "";
    const contentType = req.body?.content_type || ALLOWED_TYPES[ext];
    if (!contentType || !Object.values(ALLOWED_TYPES).includes(contentType)) {
      return res.status(400).json({ error: "Unsupported file type. Allowed: GLB, GLTF, JPG, PNG, WEBP" });
    }

    const timestamp = Date.now();
    const safeFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `uploads/${user.id}/${timestamp}_${safeFilename}`;

    if (!r2Ready) {
      // Local fallback — tell client to POST to /api/storage/upload-local
      return res.json({
        method: "local",
        key,
        upload_url: `/api/storage/upload-local`,
        public_url: `/uploads/${timestamp}_${safeFilename}`,
      });
    }

    const upload_url = buildPresignedUrl({
      accountId: R2_ACCOUNT_ID!,
      bucket: R2_BUCKET!,
      accessKeyId: R2_ACCESS_KEY_ID!,
      secretAccessKey: R2_SECRET_ACCESS_KEY!,
      key,
      contentType,
      expiresIn: 300, // 5 minutes
    });

    const publicBase = R2_PUBLIC_URL?.replace(/\/$/, "") ?? `https://pub-${R2_ACCOUNT_ID}.r2.dev`;
    res.json({
      method: "r2",
      key,
      upload_url,
      public_url: `${publicBase}/${key}`,
    });
  });

  /**
   * GET /api/storage/status
   * Returns R2 configuration status (admin only, no secrets).
   */
  router.get("/status", authenticate, requirePermission("security"), (_req, res) => {
    res.json({
      r2_configured: r2Ready,
      bucket: R2_BUCKET ?? null,
      public_url: R2_PUBLIC_URL ?? null,
    });
  });

  return router;
}
