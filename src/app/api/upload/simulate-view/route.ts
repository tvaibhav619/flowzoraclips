import { NextRequest, NextResponse } from 'next/server';
import { inMemoryR2 } from '@/lib/storage/r2';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const key = searchParams.get('key');

  if (!key) {
    return NextResponse.json({ error: 'Missing key parameter.' }, { status: 400 });
  }

  const stored = inMemoryR2.get(key);
  if (!stored) {
    return NextResponse.json({ error: 'File not found in local storage.' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(stored.buffer), {
    status: 200,
    headers: {
      'Content-Type': stored.contentType || 'application/octet-stream',
      'Content-Length': String(stored.buffer.length),
      'Cache-Control': 'no-store',
    },
  });
}
