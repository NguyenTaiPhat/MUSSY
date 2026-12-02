import path from "node:path";
import { describe, expect, it } from "vitest";
import { isUuid, sanitizeMediaUrl } from "@/types/player";
import {
  getAllSeedTracks,
  getSeedLyrics,
  getSeedTrackById,
  getSeedTrackSpecById,
} from "@/lib/catalog/seed-fallback";
import { resolveSeedAudioAbsolutePath } from "@/lib/catalog/seed-audio-path";

const TAPE_HORIZON_ID = "44444444-4444-4444-8444-444444444401";

describe("player URL and UUID helpers", () => {
  it("sanitizes relative and https media URLs while blocking unsafe protocols and control characters", () => {
    expect(sanitizeMediaUrl("  /images/seed/cover-nocturne.svg  ")).toBe(
      "/images/seed/cover-nocturne.svg",
    );
    expect(sanitizeMediaUrl("  https://cdn.example.com/audio/track.mp3?sig=1  ")).toBe(
      "https://cdn.example.com/audio/track.mp3?sig=1",
    );

    expect(sanitizeMediaUrl(null)).toBeNull();
    expect(sanitizeMediaUrl(undefined)).toBeNull();
    expect(sanitizeMediaUrl("   ")).toBeNull();
    expect(sanitizeMediaUrl("//evil.example.com/track.mp3")).toBeNull();
    expect(sanitizeMediaUrl("/\\evil.example.com/track.mp3")).toBeNull();
    expect(sanitizeMediaUrl("/images/seed\\cover.svg")).toBeNull();
    expect(sanitizeMediaUrl("http://insecure.example.com/track.mp3")).toBeNull();
    expect(sanitizeMediaUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeMediaUrl("data:audio/wav;base64,UklGRg==")).toBeNull();
    expect(sanitizeMediaUrl("https://cdn.example.com/a\nb.mp3")).toBeNull();
    expect(sanitizeMediaUrl("/images/seed/cover.svg\0")).toBeNull();
  });

  it("validates UUID strings strictly", () => {
    expect(isUuid(TAPE_HORIZON_ID)).toBe(true);
    expect(isUuid("550e8400-e29b-41d4-a716-446655440000")).toBe(true);

    expect(isUuid("ext:jamendo:12345")).toBe(false);
    expect(isUuid(` ${TAPE_HORIZON_ID} `)).toBe(false);
    expect(isUuid("11111111-1111-1111-1111-111111111111")).toBe(false);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid("")).toBe(false);
  });
});

describe("seed catalog fallback", () => {
  it("normalizes all 8 seed tracks with artist and album metadata", () => {
    const tracks = getAllSeedTracks();
    expect(tracks).toHaveLength(8);

    const first = getSeedTrackById(TAPE_HORIZON_ID);
    expect(first).toEqual({
      id: TAPE_HORIZON_ID,
      slug: "tape-horizon-sample",
      title: "Tape Horizon [Sample]",
      artistId: "11111111-1111-4111-8111-111111111101",
      artistName: "Kuro Tape Ensemble",
      artistBio: "Synthesized ambient & late-night harmonic studies (CC0 test seed artist).",
      albumId: "22222222-2222-4222-8222-222222222201",
      albumTitle: "Midnight Console Vol. 1 [Sample]",
      durationSec: 12,
      coverUrl: "/images/seed/cover-nocturne.svg",
      audioSourceType: "supabase_storage",
      sourceProvider: "cc0_seed",
      licenseType: "cc0",
      licenseAttribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
      audioPath: "seed/tape-horizon.wav",
      externalStreamUrl: null,
      externalVideoId: null,
      externalId: null,
      isDownloadable: true,
      mood: "Calm",
      bpm: 78,
    });

    expect(getSeedTrackById("99999999-9999-4999-8999-999999999999")).toBeUndefined();
  });

  it("returns raw seed track spec and parsed LRC lyrics for valid seed track IDs", () => {
    const spec = getSeedTrackSpecById(TAPE_HORIZON_ID);
    expect(spec?.localAssetPath).toBe("/audio/seed/tape-horizon.wav");
    expect(spec?.storageObjectPath).toBe("seed/tape-horizon.wav");
    expect(getSeedTrackSpecById("missing")).toBeUndefined();

    const lyrics = getSeedLyrics(TAPE_HORIZON_ID);
    expect(lyrics).toEqual({
      found: true,
      trackId: TAPE_HORIZON_ID,
      format: "lrc",
      plainText: [
        "Tape reels spinning in quiet dark",
        "Warm overtones settle across the room",
        "Night frequencies fading softly out",
      ].join("\n"),
      syncedLines: [
        { timeMs: 0, text: "Tape reels spinning in quiet dark" },
        { timeMs: 4000, text: "Warm overtones settle across the room" },
        { timeMs: 8000, text: "Night frequencies fading softly out" },
      ],
      language: "en",
      isInstrumental: false,
      sourceProvider: "manual",
      rightsAttribution: "CC0 Public Domain — Mussy Synthesized Seed Audio",
    });

    expect(getSeedLyrics("99999999-9999-4999-8999-999999999999")).toBeNull();
  });
});

describe("resolveSeedAudioAbsolutePath", () => {
  it("resolves valid storageObjectPath and localAssetPath inside public/audio/seed", () => {
    const expected = path.resolve(process.cwd(), "public", "audio", "seed", "tape-horizon.wav");

    expect(resolveSeedAudioAbsolutePath("seed/tape-horizon.wav")).toBe(expected);
    expect(resolveSeedAudioAbsolutePath("/audio/seed/tape-horizon.wav")).toBe(expected);
  });

  it("prevents directory traversal, backslashes, null bytes, and missing files", () => {
    expect(resolveSeedAudioAbsolutePath("../package.json")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("seed/../../package.json")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("/audio/seed/../../package.json")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("seed/..\\..\\package.json")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("/etc/passwd")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("seed/tape-horizon.wav\0.png")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("seed/")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("seed/missing-file.wav")).toBeNull();
    expect(resolveSeedAudioAbsolutePath("/audio/seed/missing-file.wav")).toBeNull();
  });
});
