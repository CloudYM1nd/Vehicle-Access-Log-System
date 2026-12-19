import { describe, it, expect } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import {
  canViewAttachment,
  deleteStoredImage,
  parseImageDataUrl,
  readStoredImage,
  resolveSafeUploadPath,
  saveUploadedImage,
} from "../storage";

describe("PDPA private storage and access control", () => {
  it("rejects path traversal attempts", () => {
    const root = path.join(os.tmpdir(), "val-test-root");
    expect(() => resolveSafeUploadPath("../etc/passwd", root)).toThrow();
    expect(() => resolveSafeUploadPath("/etc/passwd", root)).toThrow();
    expect(() => resolveSafeUploadPath("2026/../../secret.jpg", root)).toThrow();

    const safe = resolveSafeUploadPath("2026/12/photo.jpg", root);
    expect(safe.startsWith(root)).toBe(true);
  });

  it("saves, reads, and deletes uploaded image files inside private root", async () => {
    const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), "val-upload-"));
    try {
      const tinyPng =
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
      const parsed = parseImageDataUrl(tinyPng);
      const saved = await saveUploadedImage(
        parsed.buffer,
        parsed.mimeType,
        tempRoot,
      );

      expect(saved.storagePath.endsWith(".png")).toBe(true);
      const bytes = await readStoredImage(saved.storagePath, tempRoot);
      expect(bytes.byteLength).toBe(parsed.buffer.byteLength);

      const deleted = await deleteStoredImage(saved.storagePath, tempRoot);
      expect(deleted).toBe(true);
      const deletedAgain = await deleteStoredImage(saved.storagePath, tempRoot);
      expect(deletedAgain).toBe(false);
    } finally {
      await fs.rm(tempRoot, { recursive: true, force: true });
    }
  });

  it("enforces PDPA role policy for viewing ID_CARD_PHOTO vs VEHICLE_PHOTO", () => {
    const now = new Date("2026-12-16T10:00:00Z");
    const recentEntry = new Date("2026-12-16T08:00:00Z");
    const oldEntry = new Date("2026-12-14T08:00:00Z");

    // Admin can always view
    expect(
      canViewAttachment({
        role: "ADMIN",
        userId: "admin-1",
        attachmentKind: "ID_CARD_PHOTO",
        logGuardInId: "guard-1",
        logEntryTime: oldEntry,
        guardCanViewOwnIdPhoto: false,
        now,
      }),
    ).toBe(true);

    // Guard cannot view ID card photo when policy is disabled
    expect(
      canViewAttachment({
        role: "GUARD",
        userId: "guard-1",
        attachmentKind: "ID_CARD_PHOTO",
        logGuardInId: "guard-1",
        logEntryTime: recentEntry,
        guardCanViewOwnIdPhoto: false,
        now,
      }),
    ).toBe(false);

    // Guard can view own recent ID card photo only when explicitly enabled
    expect(
      canViewAttachment({
        role: "GUARD",
        userId: "guard-1",
        attachmentKind: "ID_CARD_PHOTO",
        logGuardInId: "guard-1",
        logEntryTime: recentEntry,
        guardCanViewOwnIdPhoto: true,
        now,
      }),
    ).toBe(true);

    // Guard cannot view another guard's ID photo or an expired shift (>12h) photo
    expect(
      canViewAttachment({
        role: "GUARD",
        userId: "guard-2",
        attachmentKind: "ID_CARD_PHOTO",
        logGuardInId: "guard-1",
        logEntryTime: recentEntry,
        guardCanViewOwnIdPhoto: true,
        now,
      }),
    ).toBe(false);
    expect(
      canViewAttachment({
        role: "GUARD",
        userId: "guard-1",
        attachmentKind: "ID_CARD_PHOTO",
        logGuardInId: "guard-1",
        logEntryTime: oldEntry,
        guardCanViewOwnIdPhoto: true,
        now,
      }),
    ).toBe(false);

    // Guard can view vehicle plate photos
    expect(
      canViewAttachment({
        role: "GUARD",
        userId: "guard-2",
        attachmentKind: "VEHICLE_PHOTO",
        logGuardInId: "guard-1",
        logEntryTime: oldEntry,
        guardCanViewOwnIdPhoto: false,
        now,
      }),
    ).toBe(true);
  });
});
