import crypto from "crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

export interface StoredFileResult {
  url: string;
  mimeType: string;
  size: number;
  demoMode?: boolean;
  disabled?: boolean;
  message?: string;
}

const MIME_MAP: Record<
  string,
  { ext: string; maxBytes: number; demoFallbackUrl: string }
> = {
  "image/jpeg": {
    ext: ".jpg",
    maxBytes: 8 * 1024 * 1024,
    demoFallbackUrl: "/demo/hero-apartment.jpg",
  },
  "image/png": {
    ext: ".png",
    maxBytes: 8 * 1024 * 1024,
    demoFallbackUrl: "/demo/hero-apartment.jpg",
  },
  "image/webp": {
    ext: ".webp",
    maxBytes: 8 * 1024 * 1024,
    demoFallbackUrl: "/demo/hero-apartment.jpg",
  },
  "application/pdf": {
    ext: ".pdf",
    maxBytes: 15 * 1024 * 1024,
    demoFallbackUrl: "/demo/aurelia-brochure.pdf",
  },
  "video/mp4": {
    ext: ".mp4",
    maxBytes: 50 * 1024 * 1024,
    demoFallbackUrl: "/demo/aurelia-showcase.mp4",
  },
  "video/webm": {
    ext: ".webm",
    maxBytes: 50 * 1024 * 1024,
    demoFallbackUrl: "/demo/aurelia-showcase.mp4",
  },
};

function verifyMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 8) return false;
  if (mime === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (mime === "application/pdf") {
    return buf.subarray(0, 4).toString("ascii") === "%PDF";
  }
  if (mime === "video/mp4") {
    return buf.length >= 12 && buf.subarray(4, 8).toString("ascii") === "ftyp";
  }
  if (mime === "video/webm") {
    return (
      buf[0] === 0x1a &&
      buf[1] === 0x45 &&
      buf[2] === 0xdf &&
      buf[3] === 0xa3
    );
  }
  return false;
}

interface S3Config {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicBaseUrl: string;
}

function getS3Config(): S3Config | null {
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.S3_BUCKET_NAME?.trim();
  const publicBaseUrl = process.env.S3_PUBLIC_BASE_URL?.trim();

  if (
    endpoint &&
    accessKeyId &&
    secretAccessKey &&
    bucketName &&
    publicBaseUrl
  ) {
    return {
      endpoint,
      accessKeyId,
      secretAccessKey,
      bucketName,
      publicBaseUrl: publicBaseUrl.replace(/\/+$/, ""),
    };
  }
  return null;
}

function hasCloudinaryConfig(): boolean {
  const url = process.env.CLOUDINARY_URL?.trim();
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  return Boolean(url || (cloudName && apiKey && apiSecret));
}

/**
 * Safe check that never throws when S3_* or CLOUDINARY_* environment variables are absent.
 */
export function isCloudStorageConfigured(): boolean {
  return Boolean(getS3Config() || hasCloudinaryConfig());
}

/**
 * Storage adapter:
 * - Never throws if S3_* or CLOUDINARY_* environment variables are missing.
 * - When S3_* variables are configured, uploads via @aws-sdk/client-s3 (PutObjectCommand) with UUID naming.
 * - In read-only portfolio demo mode (no S3_* or CLOUDINARY_* configured), returns a safe demo-mode
 *   response pointing to static /demo/ assets without throwing errors or writing to disk.
 */
export async function saveUploadedFile(file: File): Promise<StoredFileResult> {
  const rule = MIME_MAP[file.type];
  if (!rule) {
    return {
      url: "/demo/hero-apartment.jpg",
      mimeType: file.type || "application/octet-stream",
      size: file.size || 0,
      demoMode: true,
      disabled: true,
      message: "Disabled in portfolio demo mode.",
    };
  }

  const s3Config = getS3Config();
  if (!s3Config) {
    // Missing S3_* / CLOUDINARY_* environment variables -> safe no-op in portfolio demo mode
    return {
      url: rule.demoFallbackUrl,
      mimeType: file.type,
      size: file.size,
      demoMode: true,
      disabled: true,
      message: "Disabled in portfolio demo mode — using static /demo/ assets.",
    };
  }

  if (file.size <= 0 || file.size > rule.maxBytes) {
    const mb = Math.round(rule.maxBytes / (1024 * 1024));
    throw new Error(`File exceeds maximum ${mb} MB limit for ${file.type}.`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!verifyMagicBytes(buffer, file.type)) {
    throw new Error("File signature does not match declared MIME type.");
  }

  const safeName = `${crypto.randomUUID()}${rule.ext}`;
  const client = new S3Client({
    region: process.env.S3_REGION?.trim() || "auto",
    endpoint: s3Config.endpoint,
    credentials: {
      accessKeyId: s3Config.accessKeyId,
      secretAccessKey: s3Config.secretAccessKey,
    },
  });

  const objectKey = `uploads/${safeName}`;
  await client.send(
    new PutObjectCommand({
      Bucket: s3Config.bucketName,
      Key: objectKey,
      Body: buffer,
      ContentType: file.type,
    })
  );

  return {
    url: `${s3Config.publicBaseUrl}/${objectKey}`,
    mimeType: file.type,
    size: file.size,
    demoMode: false,
  };
}
