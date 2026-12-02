const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const M4A_MAJOR_BRANDS = ["M4A ", "M4B ", "mp42", "isom"] as const;

export type UploadValidationResult =
  | { ok: true; extension: string; mimeType: string; bytes: Uint8Array }
  | { ok: false; message: string };

export function sanitizeUploadFilename(filename: string): string {
  const base = filename.split(/[/\\]/).pop() || "upload";
  const lastDot = base.lastIndexOf(".");
  const rawStem = lastDot > 0 ? base.slice(0, lastDot) : base;
  const rawExt = lastDot > 0 ? base.slice(lastDot + 1) : "";

  const cleanStem =
    rawStem
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "file";
  const cleanExt = rawExt.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);

  return cleanExt ? `${cleanStem}.${cleanExt}` : cleanStem;
}

function matchesPrefix(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((val, i) => bytes[i] === val);
}

function matchesAsciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

export async function validateImageUpload(
  file: Blob,
  _filename: string,
): Promise<UploadValidationResult> {
  void _filename;
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    return { ok: false, message: "Image must be between 1 byte and 5 MB" };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());

  const isPng = matchesPrefix(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const isJpeg = matchesPrefix(bytes, [0xff, 0xd8, 0xff]);
  const isWebp = matchesAsciiAt(bytes, 0, "RIFF") && matchesAsciiAt(bytes, 8, "WEBP");

  if (!isPng && !isJpeg && !isWebp) {
    return { ok: false, message: "Unsupported or invalid image format (allowed: PNG, JPEG, WEBP)" };
  }

  if (isPng) return { ok: true, extension: "png", mimeType: "image/png", bytes };
  if (isJpeg) return { ok: true, extension: "jpg", mimeType: "image/jpeg", bytes };
  return { ok: true, extension: "webp", mimeType: "image/webp", bytes };
}

export async function validateAudioUpload(
  file: Blob,
  _filename: string,
): Promise<UploadValidationResult> {
  void _filename;
  if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
    return { ok: false, message: "Audio file must be between 1 byte and 50 MB" };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());

  const isWav = matchesAsciiAt(bytes, 0, "RIFF") && matchesAsciiAt(bytes, 8, "WAVE");
  const isOgg = matchesAsciiAt(bytes, 0, "OggS");
  const isFlac = matchesAsciiAt(bytes, 0, "fLaC");
  const isM4a =
    matchesAsciiAt(bytes, 4, "ftyp") &&
    M4A_MAJOR_BRANDS.some((brand) => matchesAsciiAt(bytes, 8, brand));
  const isMp3Id3 = matchesAsciiAt(bytes, 0, "ID3");
  const isMp3Frame =
    bytes.length >= 4 &&
    bytes[0] === 0xff &&
    ((bytes[1] ?? 0) & 0xe0) === 0xe0 &&
    ((bytes[1] ?? 0) & 0x18) !== 0x08 &&
    ((bytes[1] ?? 0) & 0x06) === 0x02 &&
    ((bytes[2] ?? 0) & 0xf0) !== 0xf0;

  if (!isWav && !isOgg && !isFlac && !isM4a && !isMp3Id3 && !isMp3Frame) {
    return {
      ok: false,
      message: "Unsupported or invalid audio format (allowed: MP3, WAV, OGG, FLAC, M4A)",
    };
  }

  if (isWav) return { ok: true, extension: "wav", mimeType: "audio/wav", bytes };
  if (isOgg) return { ok: true, extension: "ogg", mimeType: "audio/ogg", bytes };
  if (isFlac) return { ok: true, extension: "flac", mimeType: "audio/flac", bytes };
  if (isM4a) return { ok: true, extension: "m4a", mimeType: "audio/mp4", bytes };
  return { ok: true, extension: "mp3", mimeType: "audio/mpeg", bytes };
}
