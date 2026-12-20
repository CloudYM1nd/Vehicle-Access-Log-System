import { describe, expect, it } from "vitest";
import { createLoginRateLimiter } from "../rate-limit";
import {
  detectImageMagicMime,
  ImageValidationError,
  parseImageDataUrl,
} from "../storage";
import { canAdminManageUser } from "../fleet";
import { strongPasswordSchema } from "../validators";

describe("Security Hardening — Login Rate Limiter", () => {
  it("locks an account after 8 failed login attempts and unlocks after lockout window", () => {
    const limiter = createLoginRateLimiter({
      windowMs: 60_000,
      lockoutMs: 120_000,
      maxUserFailures: 8,
      maxIpFailures: 30,
    });
    const t0 = 1_000_000;

    for (let i = 0; i < 7; i += 1) {
      const res = limiter.recordFailure("10.0.0.5", "admin", t0 + i * 1000);
      expect(res.allowed).toBe(true);
    }

    const locked = limiter.recordFailure("10.0.0.5", "admin", t0 + 8000);
    expect(locked.allowed).toBe(false);
    expect(locked.reason).toBe("USER_LOCKED");
    expect(locked.retryAfterSec).toBeGreaterThan(0);

    // Still locked 10 seconds later
    expect(limiter.check("10.0.0.5", "admin", t0 + 18_000).allowed).toBe(false);

    // Unlocked after lockoutMs elapses
    expect(limiter.check("10.0.0.5", "admin", t0 + 8000 + 120_001).allowed).toBe(
      true,
    );
  });

  it("resets user failure counter after a successful login", () => {
    const limiter = createLoginRateLimiter({ maxUserFailures: 3 });
    const t0 = 2_000_000;
    limiter.recordFailure("10.0.0.9", "guard1", t0);
    limiter.recordFailure("10.0.0.9", "guard1", t0 + 100);
    limiter.recordSuccess("guard1");

    const afterReset = limiter.recordFailure("10.0.0.9", "guard1", t0 + 200);
    expect(afterReset.allowed).toBe(true);
  });

  it("blocks credential stuffing from a single IP across many usernames", () => {
    const limiter = createLoginRateLimiter({
      maxUserFailures: 8,
      maxIpFailures: 5,
    });
    const t0 = 3_000_000;
    for (let i = 0; i < 4; i += 1) {
      expect(limiter.recordFailure("192.168.1.99", `user${i}`, t0).allowed).toBe(
        true,
      );
    }
    const blocked = limiter.recordFailure("192.168.1.99", "user99", t0 + 10);
    expect(blocked.allowed).toBe(false);
    expect(blocked.reason).toBe("IP_LOCKED");
  });
});

describe("Security Hardening — Image Magic-Byte Validation", () => {
  const validPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
  ]);
  const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const validWebp = Buffer.from("RIFF\x24\x00\x00\x00WEBPVP8 ", "binary");

  it("detects valid JPEG, PNG, and WebP headers", () => {
    expect(detectImageMagicMime(validPng)).toBe("image/png");
    expect(detectImageMagicMime(validJpeg)).toBe("image/jpeg");
    expect(detectImageMagicMime(validWebp)).toBe("image/webp");
    expect(detectImageMagicMime(Buffer.from("<svg onload=alert(1)>"))).toBeNull();
  });

  it("accepts genuine image data URLs and rejects spoofed HTML/SVG payloads", () => {
    const pngUrl = `data:image/png;base64,${validPng.toString("base64")}`;
    expect(parseImageDataUrl(pngUrl).mimeType).toBe("image/png");

    const spoofedHtml = `data:image/jpeg;base64,${Buffer.from(
      "<html><script>alert(1)</script></html>",
    ).toString("base64")}`;
    expect(() => parseImageDataUrl(spoofedHtml)).toThrow(ImageValidationError);

    // Mismatched header: PNG bytes declared as JPEG
    const mismatched = `data:image/jpeg;base64,${validPng.toString("base64")}`;
    expect(() => parseImageDataUrl(mismatched)).toThrow(ImageValidationError);
  });
});

describe("Security Hardening — Admin Privilege Boundaries & Password Policy", () => {
  it("prevents Zone Admins from modifying Super Admins or cross-zone accounts", () => {
    const superAdmin = { role: "ADMIN" as const, zoneId: null };
    const zoneAdminA = { role: "ADMIN" as const, zoneId: "zone-a" };
    const staffZoneA = { role: "STAFF" as const, zoneId: "zone-a" };
    const staffZoneB = { role: "STAFF" as const, zoneId: "zone-b" };

    expect(canAdminManageUser(superAdmin, zoneAdminA)).toBe(true);
    expect(canAdminManageUser(superAdmin, staffZoneB)).toBe(true);

    expect(canAdminManageUser(zoneAdminA, staffZoneA)).toBe(true);
    expect(canAdminManageUser(zoneAdminA, superAdmin)).toBe(false);
    expect(canAdminManageUser(zoneAdminA, staffZoneB)).toBe(false);
    expect(canAdminManageUser(staffZoneA, staffZoneA)).toBe(false);
  });

  it("enforces alphanumeric 8+ character password strength", () => {
    expect(strongPasswordSchema.safeParse("1234567").success).toBe(false);
    expect(strongPasswordSchema.safeParse("12345678").success).toBe(false);
    expect(strongPasswordSchema.safeParse("abcdefgh").success).toBe(false);
    expect(strongPasswordSchema.safeParse("Guard2026!").success).toBe(true);
  });
});
