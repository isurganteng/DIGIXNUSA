import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { config } from '../config.js';
import { AppError } from '../errors.js';

interface DetectedImage {
  ext: 'jpg' | 'png' | 'webp';
  mimeType: string;
}

function detectImage(buffer: Buffer): DetectedImage | null {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mimeType: 'image/jpeg' };
  }

  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((byte, index) => buffer[index] === byte)) {
    return { ext: 'png', mimeType: 'image/png' };
  }

  if (
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: 'webp', mimeType: 'image/webp' };
  }

  return null;
}

async function saveUpload(request: FastifyRequest) {
  const file = await request.file();
  if (!file) {
    throw AppError.badRequest('File tidak ditemukan. Gunakan field multipart bernama "file".');
  }

  const buffer = await file.toBuffer();
  if (buffer.length === 0) {
    throw AppError.badRequest('File kosong.');
  }

  const detected = detectImage(buffer);
  if (!detected) {
    throw AppError.validation('Format gambar harus JPEG, PNG, atau WebP.');
  }

  const now = new Date();
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const directory = path.join(config.UPLOAD_DIR, year, month);
  await mkdir(directory, { recursive: true });

  const filename = `${randomUUID()}.${detected.ext}`;
  await writeFile(path.join(directory, filename), buffer);

  const relativePath = `${year}/${month}/${filename}`;
  const baseUrl = config.PUBLIC_API_URL.replace(/\/+$/, '');

  return {
    url: `${baseUrl}/uploads/${relativePath}`,
    path: `/uploads/${relativePath}`,
    mimeType: detected.mimeType,
    size: buffer.length,
  };
}

export async function uploadRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    '/merchant/uploads',
    {
      preHandler: [app.requireRole('MERCHANT', 'ADMIN')],
      schema: { tags: ['merchant'], summary: 'Upload a product or store image' },
    },
    saveUpload,
  );

  app.post(
    '/visitor/uploads',
    {
      preHandler: [app.requireRole('VISITOR', 'ADMIN')],
      schema: { tags: ['visitor'], summary: 'Upload a purchase proof image' },
    },
    saveUpload,
  );
}
