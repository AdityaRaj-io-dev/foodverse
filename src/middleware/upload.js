import crypto from 'crypto';
import fs from 'fs/promises';
import multer from 'multer';
import path from 'path';
import { UPLOAD_MAX_SIZE_BYTES, UPLOADS_DIR } from '../config.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXT_MAP = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function createUploader(subfolder) {
  const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
      try {
        const dest = path.join(UPLOADS_DIR, subfolder);
        await fs.mkdir(dest, { recursive: true });
        cb(null, dest);
      } catch (err) {
        cb(err);
      }
    },
    filename: (req, file, cb) => {
      const ext = ALLOWED_EXT_MAP[file.mimetype] || '.jpg';
      const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      cb(null, unique);
    },
  });

  return multer({
    storage,
    limits: {
      fileSize: UPLOAD_MAX_SIZE_BYTES,
    },
    fileFilter: (req, file, cb) => {
      if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
        cb(new Error('Only JPG, PNG, and WEBP image files are allowed'));
        return;
      }
      cb(null, true);
    },
  });
}

// Verify file magic bytes on disk so spoofed Content-Type headers are rejected
export async function validateUploadedImageMagicBytes(filePath) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buffer, 0, 12, 0);
    if (bytesRead < 4) return false;

    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isWebp =
      bytesRead >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    return isJpeg || isPng || isWebp;
  } finally {
    await handle.close();
  }
}

export async function removeFilesQuietly(filePaths) {
  for (const fp of filePaths) {
    if (!fp) continue;
    try {
      await fs.unlink(fp);
    } catch {
      // Ignore cleanup errors
    }
  }
}

export const uploadComplaintImages = createUploader('complaints');
export const uploadMenuImage = createUploader('menu');
export const uploadAvatarImage = createUploader('avatars');
