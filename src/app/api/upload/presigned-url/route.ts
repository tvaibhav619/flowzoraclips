import { NextRequest, NextResponse } from 'next/server';
import { getPresignedUploadUrl } from '@/lib/storage/r2';
import { validateProcessingEligibility } from '@/lib/billing/credits';

const EXTENSION_TO_MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
};

const MIME_ALIASES: Record<string, string> = {
  'audio/mp3': 'audio/mpeg',
  'audio/x-mpeg': 'audio/mpeg',
  'audio/mpeg3': 'audio/mpeg',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/x-m4a': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'video/x-quicktime': 'video/quicktime',
};

const ALLOWED_CONTENT_TYPES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-matroska',
  'video/x-msvideo',
  'audio/mpeg',
  'audio/wav',
  'audio/mp4',
  'audio/ogg',
  'audio/flac',
  'audio/webm',
]);

function resolveNormalizedContentType(filename: string, rawContentType?: string): string | null {
  const lowerMime = (rawContentType || '').split(';')[0].trim().toLowerCase();
  const aliased = MIME_ALIASES[lowerMime] || lowerMime;
  if (aliased && ALLOWED_CONTENT_TYPES.has(aliased)) {
    return aliased;
  }
  const dotIdx = filename.lastIndexOf('.');
  const ext = dotIdx >= 0 ? filename.slice(dotIdx).toLowerCase() : '';
  return EXTENSION_TO_MIME[ext] || null;
}

const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 500MB ceiling

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      filename,
      contentType,
      fileSize,
      userId = 'demo-user-1',
      estimatedDurationSec = 300,
    } = body;

    if (!filename || typeof filename !== 'string') {
      return NextResponse.json(
        { success: false, error: 'Filename is required.' },
        { status: 400 }
      );
    }

    const normalizedContentType = resolveNormalizedContentType(filename, contentType);
    if (!normalizedContentType) {
      return NextResponse.json(
        {
          success: false,
          error: `Unsupported file type: "${contentType || filename}". Please upload MP4, MOV, WebM, MKV, MP3, WAV, M4A, OGG, or FLAC files.`,
        },
        { status: 400 }
      );
    }

    if (fileSize && fileSize > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        {
          success: false,
          error: `File size (${(fileSize / (1024 * 1024)).toFixed(1)}MB) exceeds maximum limit of 500MB.`,
        },
        { status: 400 }
      );
    }

    // Validate user eligibility (serverless duration cap, measured from real media duration)
    const eligibility = await validateProcessingEligibility(userId, estimatedDurationSec);
    if (!eligibility.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: eligibility.reason,
          creditsRemaining: eligibility.creditsRemaining,
          plan: eligibility.plan,
        },
        { status: 403 }
      );
    }

    const presigned = await getPresignedUploadUrl({
      userId,
      filename,
      contentType: normalizedContentType,
    });

    return NextResponse.json({
      success: true,
      uploadUrl: presigned.uploadUrl,
      fileKey: presigned.fileKey,
      publicUrl: presigned.publicUrl,
      contentType: normalizedContentType,
      isSimulated: presigned.isSimulated,
    });
  } catch (error: any) {
    console.error('Presigned upload URL generation error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to generate upload URL' },
      { status: 500 }
    );
  }
}
