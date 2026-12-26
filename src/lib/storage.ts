import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export class ImageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageValidationError";
  }
}

/**
 * Inspects actual file header magic bytes to verify the buffer is truly a
 * JPEG, PNG, or WebP image (blocks spoofed HTML/SVG/script uploads).
 */
export function detectImageMagicMime(
  buffer: Buffer,
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return "image/png";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function getUploadRootDir(): string {
  const configured = process.env.UPLOAD_DIR || "./data/uploads";
  return path.resolve(process.cwd(), configured);
}

/**
 * Resolves a relative storagePath safely inside UPLOAD_DIR and rejects
 * any path traversal attempt (e.g. `../`, absolute paths, null bytes).
 */
export function resolveSafeUploadPath(
  relativePath: string,
  rootDir: string = getUploadRootDir(),
): string {
  if (!relativePath || relativePath.includes("\0")) {
    throw new Error("Invalid storage path");
  }
  const normalizedRoot = path.resolve(rootDir);
  const resolved = path.resolve(normalizedRoot, relativePath);
  const relative = path.relative(normalizedRoot, resolved);

  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    resolved === normalizedRoot
  ) {
    throw new Error("Path traversal detected");
  }

  return resolved;
}

export function validateImageUpload(
  mimeType: string,
  sizeBytes: number,
  buffer?: Buffer,
): void {
  const normalized =
    mimeType.toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : mimeType.toLowerCase();
  if (!ALLOWED_MIME_TO_EXT[normalized]) {
    throw new ImageValidationError(
      "รองรับเฉพาะไฟล์รูปภาพ JPEG, PNG หรือ WebP เท่านั้น",
    );
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    throw new ImageValidationError("ขนาดไฟล์รูปภาพต้องไม่เกิน 5 MB");
  }
  if (buffer) {
    const detected = detectImageMagicMime(buffer);
    if (!detected || detected !== normalized) {
      throw new ImageValidationError(
        "เนื้อหาไฟล์รูปภาพไม่ถูกต้องหรือไม่ตรงกับนามสกุลที่ระบุ",
      );
    }
  }
}

export async function saveUploadedImage(
  buffer: Buffer,
  mimeType: string,
  rootDir: string = getUploadRootDir(),
  subDir?: string,
): Promise<{ storagePath: string; sizeBytes: number; mimeType: string }> {
  const normalizedMime =
    mimeType.toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : mimeType.toLowerCase();
  validateImageUpload(normalizedMime, buffer.byteLength, buffer);

  const ext = ALLOWED_MIME_TO_EXT[normalizedMime];
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const filename = `${crypto.randomUUID()}${ext}`;
  const relativePath = subDir
    ? path.posix.join(subDir, year, month, filename)
    : path.posix.join(year, month, filename);

  const absolutePath = resolveSafeUploadPath(relativePath, rootDir);
  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, buffer);

  return {
    storagePath: relativePath,
    sizeBytes: buffer.byteLength,
    mimeType: normalizedMime,
  };
}

/**
 * Parses a base64 Data URL (`data:image/jpeg;base64,...`) safely into Buffer + MIME
 * and validates actual magic bytes to prevent MIME spoofing.
 */
export function parseImageDataUrl(dataUrl: string): {
  buffer: Buffer;
  mimeType: string;
} {
  const trimmed = dataUrl.trim();
  const maxBase64Len = Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 128;
  if (trimmed.length > maxBase64Len) {
    throw new ImageValidationError("ขนาดไฟล์รูปภาพต้องไม่เกิน 5 MB");
  }

  const match =
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      trimmed,
    );
  if (!match) {
    throw new ImageValidationError("รูปแบบไฟล์รูปภาพไม่ถูกต้อง");
  }
  const mimeType =
    match[1].toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  validateImageUpload(mimeType, buffer.byteLength, buffer);
  return { buffer, mimeType };
}

export async function readStoredImage(
  storagePath: string,
  rootDir: string = getUploadRootDir(),
): Promise<Buffer> {
  const absolutePath = resolveSafeUploadPath(storagePath, rootDir);
  return fs.readFile(absolutePath);
}

export async function deleteStoredImage(
  storagePath: string,
  rootDir: string = getUploadRootDir(),
): Promise<boolean> {
  try {
    const absolutePath = resolveSafeUploadPath(storagePath, rootDir);
    await fs.unlink(absolutePath);
    return true;
  } catch (err: unknown) {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code?: string }).code === "ENOENT"
    ) {
      return false;
    }
    throw err;
  }
}

/**
 * Evaluates PDPA access policy for viewing a stored photo attachment.
 */
export function canViewAttachment(params: {
  role: "ADMIN" | "SECURITY_SUPERVISOR" | "GUARD" | "RECEPTION" | "STAFF";
  userId: string;
  attachmentKind: "VEHICLE_PHOTO" | "ID_CARD_PHOTO";
  logGuardInId: string;
  logEntryTime: Date;
  guardCanViewOwnIdPhoto: boolean;
  now?: Date;
}): boolean {
  if (params.role === "ADMIN") return true;
  if (params.role === "STAFF") return false;
  if (params.attachmentKind === "VEHICLE_PHOTO") return true;

  // ID_CARD_PHOTO for GUARD / SECURITY_SUPERVISOR / RECEPTION: strictly controlled by PDPA setting and 12-hour shift window
  if (!params.guardCanViewOwnIdPhoto) return false;
  if (params.logGuardInId !== params.userId) return false;

  const now = params.now ?? new Date();
  const twelveHoursMs = 12 * 60 * 60 * 1000;
  return now.getTime() - params.logEntryTime.getTime() <= twelveHoursMs;
}
