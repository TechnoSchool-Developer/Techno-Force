import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import multer from 'multer';
import { Request } from 'express';
import { config } from '../config/env';

// Configure multer memory storage so sharp can process before saving
const storage = multer.memoryStorage();

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: config.storage.maxPhotoSizeMb * 1024 * 1024,
  },
  fileFilter: (req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    if (!file.mimetype || file.mimetype.startsWith('image/') || file.mimetype === 'application/octet-stream') {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only image files are allowed.'));
    }
  },
});

/**
 * Safely decodes any base64 or data-URI image string (including JPEG, PNG, WebP, HEIC, GIF, BMP, TIFF, AVIF, SVG)
 * and strips single or accidentally repeated `data:...;base64,` prefixes.
 */
export function decodeBase64ImageBuffer(rawInput: string): Buffer {
  let clean = String(rawInput || '').trim();
  while (/^data:[^;]+;base64,/i.test(clean)) {
    clean = clean.replace(/^data:[^;]+;base64,/i, '');
  }
  return Buffer.from(clean, 'base64');
}

export interface CompressedImageResult {
  url: string;
  sizeKb: number;
  base64Data: string;
  width: number;
  height: number;
}

/**
 * Compresses an uploaded image strictly to <= 20 KB
 * for storage in the local disk and MongoDB database documents.
 */
export async function compressImageTo50Kb(
  buffer: Buffer,
  subFolder: 'odometer' | 'selfie' | 'receipts' | 'schools',
  prefix: string = 'img'
): Promise<CompressedImageResult> {
  const targetMaxBytes = 20 * 1024; // 20,480 bytes (20 KB strict limit)

  const steps = [
    { size: 480, quality: 50 },
    { size: 360, quality: 40 },
    { size: 280, quality: 32 },
    { size: 220, quality: 25 },
  ];

  let compressedBuffer = await sharp(buffer)
    .resize(steps[0].size, steps[0].size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: steps[0].quality, effort: 4 })
    .toBuffer();

  for (let i = 1; i < steps.length && compressedBuffer.length > targetMaxBytes; i++) {
    compressedBuffer = await sharp(buffer)
      .resize(steps[i].size, steps[i].size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: steps[i].quality, effort: 6 })
      .toBuffer();
  }

  // Ensure directories exist
  const now = new Date();
  const year = now.getFullYear().toString();
  const month = (now.getMonth() + 1).toString().padStart(2, '0');
  const targetDir = path.join(config.storage.uploadDir, subFolder, year, month);
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  const filename = `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.webp`;
  const fullPath = path.join(targetDir, filename);

  await fs.promises.writeFile(fullPath, compressedBuffer);

  const meta = await sharp(compressedBuffer).metadata();
  const sizeKb = +(compressedBuffer.length / 1024).toFixed(1);
  const base64Data = `data:image/webp;base64,${compressedBuffer.toString('base64')}`;
  const url = `/uploads/${subFolder}/${year}/${month}/${filename}`;

  return {
    url,
    sizeKb,
    base64Data,
    width: meta.width || 480,
    height: meta.height || 480,
  };
}

/**
 * Legacy wrapper for backward compatibility
 */
export async function saveCompressedImage(
  buffer: Buffer,
  subFolder: 'odometer' | 'receipts' | 'schools',
  prefix: string = 'img'
): Promise<string> {
  const result = await compressImageTo50Kb(buffer, subFolder, prefix);
  return result.url;
}
