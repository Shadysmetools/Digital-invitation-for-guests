import { NextResponse } from 'next/server';
import { MAX_PHOTOS, clientIp, countPhotos, rateLimited, signPhotoUploads } from '@/lib/store';

const MAX_PER_REQUEST = 10;

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === 'string' ? body.name.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  const count = Number(body?.count);
  if (!name || !Number.isInteger(count) || count < 1 || count > MAX_PER_REQUEST) {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  // about 300 photos an hour per phone, and a ceiling for the whole night to stay in the free plan
  if (await rateLimited(`photos:${clientIp(request)}`, 30, 60 * 60 * 1000)) {
    return NextResponse.json({ error: 'busy' }, { status: 429 });
  }
  try {
    if ((await countPhotos()) + count > MAX_PHOTOS) return NextResponse.json({ error: 'full' }, { status: 409 });
    return NextResponse.json({ uploads: await signPhotoUploads(name, count) });
  } catch (err) {
    console.error('photo upload sign failed', err?.message);
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
