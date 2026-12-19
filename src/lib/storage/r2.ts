import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { getRealEnv } from '@/lib/config/env';

// Local in-memory simulation storage
export const inMemoryR2 = new Map<string, { buffer: Buffer; contentType: string; uploadedAt: string }>();

function getR2BucketName(): string {
  return getRealEnv('R2_BUCKET_NAME') || 'flowzora-clips';
}

function getR2PublicDomain(): string {
  return (getRealEnv('R2_PUBLIC_DOMAIN') || 'https://r2.flowzoraclips.com').replace(/\/$/, '');
}

function getR2Client(): S3Client | null {
  const rawAccountId = getRealEnv('R2_ACCOUNT_ID') || '';
  const accountId = rawAccountId
    .replace(/^https?:\/\//i, '')
    .replace(/\.r2\.cloudflarestorage\.com.*$/i, '')
    .replace(/\/+$/, '')
    .trim();
  const accessKeyId = getRealEnv('R2_ACCESS_KEY_ID')?.trim();
  const secretAccessKey = getRealEnv('R2_SECRET_ACCESS_KEY')?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    forcePathStyle: true,
    // AWS SDK v3.729+ injects x-amz-checksum-crc32=AAAAAA== onto presigned
    // PutObject URLs by default, which breaks browser direct PUTs to Cloudflare R2.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

/**
 * Generates an isolated R2 storage key for raw podcast uploads or rendered exports.
 */
export function generateStorageKey(userId: string, filename: string, type: 'raw' | 'export' = 'raw'): string {
  const cleanFilename = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
  const timestamp = Date.now();
  if (type === 'export') {
    return `exports/${userId}/${timestamp}_${cleanFilename}`;
  }
  return `raw/${userId}/${timestamp}_${cleanFilename}`;
}

/**
 * Generates a presigned PUT URL allowing the creator's browser to stream video/audio directly to R2.
 * Bypasses Next.js / Vercel serverless request body limits (4.5MB).
 */
export async function getPresignedUploadUrl({
  userId,
  filename,
  contentType,
  expiresInSec = 900, // 15 minutes
}: {
  userId: string;
  filename: string;
  contentType: string;
  expiresInSec?: number;
}): Promise<{ uploadUrl: string; fileKey: string; publicUrl: string; isSimulated: boolean }> {
  const fileKey = generateStorageKey(userId, filename, 'raw');
  const client = getR2Client();

  if (client) {
    const command = new PutObjectCommand({
      Bucket: getR2BucketName(),
      Key: fileKey,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(client, command, { expiresIn: expiresInSec });
    const publicUrl = `${getR2PublicDomain()}/${fileKey}`;

    return {
      uploadUrl,
      fileKey,
      publicUrl,
      isSimulated: false,
    };
  }

  // Simulated presigned upload URL for local dev and preview
  const simulatedUploadUrl = `/api/upload/simulate-upload?key=${encodeURIComponent(fileKey)}`;
  const publicUrl = `/api/upload/simulate-view?key=${encodeURIComponent(fileKey)}`;

  return {
    uploadUrl: simulatedUploadUrl,
    fileKey,
    publicUrl,
    isSimulated: true,
  };
}

/**
 * Generates a presigned GET URL to securely retrieve raw video or rendered vertical clips.
 */
export async function getPresignedDownloadUrl(fileKey: string, expiresInSec: number = 3600): Promise<string> {
  const client = getR2Client();

  if (client) {
    const command = new GetObjectCommand({
      Bucket: getR2BucketName(),
      Key: fileKey,
    });
    return getSignedUrl(client, command, { expiresIn: expiresInSec });
  }

  return `${getR2PublicDomain()}/${fileKey}`;
}

/**
 * Uploads a Buffer directly to R2 from server environment (e.g. from YouTube audio extraction).
 */
export async function uploadBufferToR2(
  fileKey: string,
  buffer: Buffer,
  contentType: string
): Promise<{ fileKey: string; publicUrl: string }> {
  const client = getR2Client();

  if (client) {
    await client.send(
      new PutObjectCommand({
        Bucket: getR2BucketName(),
        Key: fileKey,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return {
      fileKey,
      publicUrl: `${getR2PublicDomain()}/${fileKey}`,
    };
  }

  // Fallback to in-memory store
  inMemoryR2.set(fileKey, {
    buffer,
    contentType,
    uploadedAt: new Date().toISOString(),
  });

  return {
    fileKey,
    publicUrl: `http://localhost:3000/api/upload/simulate-view?key=${encodeURIComponent(fileKey)}`,
  };
}

/**
 * Retrieves a file Buffer from Cloudflare R2 or in-memory fallback.
 */
export async function getBufferFromR2(fileKey: string): Promise<Buffer | null> {
  const client = getR2Client();

  if (client) {
    try {
      const res = await client.send(
        new GetObjectCommand({
          Bucket: getR2BucketName(),
          Key: fileKey,
        })
      );

      if (res.Body) {
        const byteArray = await res.Body.transformToByteArray();
        return Buffer.from(byteArray);
      }
    } catch (err: any) {
      console.error(`[R2] getBufferFromR2 failed for key "${fileKey}":`, err.message);
    }
  }

  // Fallback to in-memory store
  const stored = inMemoryR2.get(fileKey);
  if (stored) {
    return stored.buffer;
  }

  return null;
}
