import { describe, expect, it } from "vitest";
import {
  sanitizeUploadFilename,
  validateAudioUpload,
  validateImageUpload,
} from "@/lib/security/upload-validator";

function makeBlob(bytes: number[], type: string): Blob {
  return new Blob([new Uint8Array(bytes)], { type });
}

function asciiBytes(text: string): number[] {
  return Array.from(new TextEncoder().encode(text));
}

describe("upload magic-byte validator", () => {
  it("accepts valid PNG, JPEG, and WEBP image bytes", async () => {
    const pngHeader = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00];
    const pngRes = await validateImageUpload(makeBlob(pngHeader, "image/png"), "avatar.png");
    expect(pngRes.ok).toBe(true);
    if (pngRes.ok) {
      expect(pngRes.extension).toBe("png");
      expect(pngRes.mimeType).toBe("image/png");
    }

    const jpegHeader = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10];
    const jpegRes = await validateImageUpload(makeBlob(jpegHeader, "image/jpeg"), "cover.jpg");
    expect(jpegRes.ok).toBe(true);
    if (jpegRes.ok) {
      expect(jpegRes.extension).toBe("jpg");
      expect(jpegRes.mimeType).toBe("image/jpeg");
    }

    const webpHeader = [...asciiBytes("RIFF"), 0x24, 0x00, 0x00, 0x00, ...asciiBytes("WEBP")];
    const webpRes = await validateImageUpload(makeBlob(webpHeader, "image/webp"), "cover.webp");
    expect(webpRes.ok).toBe(true);
    if (webpRes.ok) {
      expect(webpRes.extension).toBe("webp");
      expect(webpRes.mimeType).toBe("image/webp");
    }
  });

  it("rejects disguised HTML payload claiming image/png", async () => {
    const htmlBytes = asciiBytes("<script>alert(1)</script>");
    const res = await validateImageUpload(makeBlob(htmlBytes, "image/png"), "evil.png");
    expect(res.ok).toBe(false);
  });

  it("accepts valid RIFF WAVE, ID3 MP3, MPEG frame MP3, and M4A audio bytes", async () => {
    const wavHeader = [
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
      0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20,
    ];
    const wavRes = await validateAudioUpload(makeBlob(wavHeader, "audio/wav"), "tone.wav");
    expect(wavRes.ok).toBe(true);
    if (wavRes.ok) {
      expect(wavRes.extension).toBe("wav");
    }

    const id3Mp3 = [...asciiBytes("ID3"), 0x04, 0x00, 0x00, 0x00];
    const id3Res = await validateAudioUpload(makeBlob(id3Mp3, "audio/mpeg"), "song.mp3");
    expect(id3Res.ok).toBe(true);
    if (id3Res.ok) {
      expect(id3Res.extension).toBe("mp3");
      expect(id3Res.mimeType).toBe("audio/mpeg");
    }

    const mp3Frame = [0xff, 0xfb, 0x90, 0x00, 0x00];
    const frameRes = await validateAudioUpload(makeBlob(mp3Frame, "audio/mpeg"), "raw.mp3");
    expect(frameRes.ok).toBe(true);
    if (frameRes.ok) {
      expect(frameRes.extension).toBe("mp3");
    }

    const m4aBytes = [0x00, 0x00, 0x00, 0x18, ...asciiBytes("ftypM4A "), 0x00, 0x00, 0x00, 0x00];
    const m4aRes = await validateAudioUpload(makeBlob(m4aBytes, "audio/mp4"), "track.m4a");
    expect(m4aRes.ok).toBe(true);
    if (m4aRes.ok) {
      expect(m4aRes.extension).toBe("m4a");
      expect(m4aRes.mimeType).toBe("audio/mp4");
    }
  });

  it("rejects UTF-16LE BOM and non-audio ftyp brands such as heic", async () => {
    const utf16Bom = [0xff, 0xfe, 0x41, 0x00, 0x42, 0x00];
    const bomRes = await validateAudioUpload(makeBlob(utf16Bom, "audio/mpeg"), "bom.mp3");
    expect(bomRes.ok).toBe(false);

    const heicBytes = [0x00, 0x00, 0x00, 0x18, ...asciiBytes("ftypheic"), 0x00, 0x00];
    const heicRes = await validateAudioUpload(makeBlob(heicBytes, "audio/mp4"), "photo.heic");
    expect(heicRes.ok).toBe(false);
  });

  it("rejects 0-byte and oversized image and audio uploads", async () => {
    expect((await validateImageUpload(makeBlob([], "image/png"), "empty.png")).ok).toBe(false);
    expect((await validateAudioUpload(makeBlob([], "audio/mpeg"), "empty.mp3")).ok).toBe(false);

    const oversizedImage = { size: 5 * 1024 * 1024 + 1 } as unknown as Blob;
    expect((await validateImageUpload(oversizedImage, "huge.png")).ok).toBe(false);

    const oversizedAudio = { size: 50 * 1024 * 1024 + 1 } as unknown as Blob;
    expect((await validateAudioUpload(oversizedAudio, "huge.mp3")).ok).toBe(false);
  });

  it("sanitizes path traversal from filenames", () => {
    expect(sanitizeUploadFilename("../../My Cover!!.png")).toBe("my-cover.png");
  });
});
