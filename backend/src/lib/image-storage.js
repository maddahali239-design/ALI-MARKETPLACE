import crypto from 'node:crypto';
import { config } from '../config.js';
import { AppError } from '../http.js';

const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function imageMatchesType(bytes, mimeType) {
  const isPng = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  const isWebp = bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  return (mimeType === 'image/png' && isPng) || (mimeType === 'image/jpeg' && isJpeg) || (mimeType === 'image/webp' && isWebp);
}

export async function uploadImageToStorage({ ownerId, bytes, mimeType, maxBytes = 2_500_000 }) {
  const extension = extensions[mimeType];
  if (!extension || !imageMatchesType(bytes, mimeType)) throw new AppError(400, 'The image data does not match its file type');
  if (!bytes.length || bytes.length > maxBytes) throw new AppError(413, 'Image is too large to upload');
  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new AppError(503, 'Image uploads need SUPABASE_SERVICE_ROLE_KEY configured in the backend .env');
  }

  const bucket = config.supabaseStorageBucket;
  const path = `${ownerId}/${crypto.randomUUID()}.${extension}`;
  const headers = { apikey: config.supabaseServiceRoleKey, Authorization: `Bearer ${config.supabaseServiceRoleKey}` };
  let uploaded;
  try {
    uploaded = await fetch(`${config.supabaseUrl}/storage/v1/object/${bucket}/${path}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': mimeType, 'x-upsert': 'false' },
      body: bytes
    });
  } catch {
    throw new AppError(502, 'Image storage could not be reached. Try again.');
  }
  if (!uploaded.ok) {
    const detail = await uploaded.json().catch(() => ({}));
    if (uploaded.status === 404) throw new AppError(503, `Create the "${bucket}" bucket in Supabase Storage before uploading images`);
    throw new AppError(502, detail.message || 'Image upload failed');
  }
  return `${config.supabaseUrl}/storage/v1/object/public/${bucket}/${path}`;
}
