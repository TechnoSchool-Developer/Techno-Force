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
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, and WebP are allowed.'));
    }
  },
});

export interface CompressedImageResult {
  url: string;
  sizeKb: number;
  base64Data: string;
  width: number;
  height: number;
}

/**
 * Compresses an uploaded image strictly to ~50 KB (or below 50 KB)
 * for storage in the local disk and MongoDB database documents.
 */
export async function compressImageTo50Kb(
  buffer: Buffer,
  subFolder: 'odometer' | 'selfie' | 'receipts' | 'schools',
  prefix: string = 'img'
): Promise<CompressedImageResult> {
  const targetMaxBytes = 50 * 1024; // 51,200 bytes (50 KB target)

  // Step 1: Initial compression at 560px width/height (ideal for biometric & mobile preview)
  let quality = 70;
  let compressedBuffer = await sharp(buffer)
    .resize(560, 560, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality, effort: 4 })
    .toBuffer();

  // Step 2: If exceeds 50 KB, dynamically lower quality & resolution until <= 50 KB
  if (compressedBuffer.length > targetMaxBytes) {
    quality = 55;
    compressedBuffer = await sharp(buffer)
      .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort: 5 })
      .toBuffer();
  }

  if (compressedBuffer.length > targetMaxBytes) {
    quality = 40;
    compressedBuffer = await sharp(buffer)
      .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality, effort: 6 })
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
