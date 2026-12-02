import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SEED_TRACKS,
  SEED_ALBUMS,
  SEED_ARTISTS,
  SEED_GENRES,
  SEED_COVERS,
  SEED_PLAYLISTS,
} from "../../supabase/seed/seed-data";

describe("CC0 seed catalog & generated audio", () => {
  it("keeps catalog referential consistency and CC0 licensing labels", () => {
    expect(SEED_ARTISTS.length).toBeGreaterThanOrEqual(4);
    expect(SEED_ALBUMS.length).toBeGreaterThanOrEqual(4);
    expect(SEED_GENRES.length).toBeGreaterThanOrEqual(6);
    expect(SEED_TRACKS.length).toBe(8);
    expect(SEED_COVERS.length).toBe(4);
    expect(SEED_PLAYLISTS.length).toBe(2);

    const artistIds = new Set(SEED_ARTISTS.map((a) => a.id));
    const albumIds = new Set(SEED_ALBUMS.map((a) => a.id));
    const trackIds = new Set(SEED_TRACKS.map((t) => t.id));

    for (const track of SEED_TRACKS) {
      expect(artistIds.has(track.artist_id)).toBe(true);
      if (track.album_id) expect(albumIds.has(track.album_id)).toBe(true);
      expect(track.license_type).toBe("cc0");
      expect(track.rights_status).toBe("verified");
      expect(track.title).toContain("[Sample]");
    }

    for (const playlist of SEED_PLAYLISTS) {
      expect(playlist.is_curated).toBe(true);
      expect(playlist.is_public).toBe(true);
      expect(playlist.title).toContain("[Sample]");
      expect(playlist.track_ids.length).toBe(4);
      for (const tid of playlist.track_ids) {
        expect(trackIds.has(tid)).toBe(true);
      }
    }
  });

  it("generated WAV files and SVG covers match seed specs", () => {
    for (const track of SEED_TRACKS) {
      const filePath = path.resolve(process.cwd(), "public", track.localAssetPath.replace(/^\//, ""));
      expect(fs.existsSync(filePath)).toBe(true);
      const buf = fs.readFileSync(filePath);
      expect(buf.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(buf.subarray(8, 12).toString("ascii")).toBe("WAVE");
      // 22050 Hz * 16-bit mono = 44100 bytes/sec + 44 byte header
      const expectedMinBytes = 44 + track.duration_sec * 44100;
      expect(buf.length).toBe(expectedMinBytes);
    }

    for (const cover of SEED_COVERS) {
      const svgPath = path.resolve(process.cwd(), "public/images/seed", cover.file);
      expect(fs.existsSync(svgPath)).toBe(true);
      const svgContent = fs.readFileSync(svgPath, "utf8");
      expect(svgContent).toContain(`<title>${cover.title}</title>`);
    }
  });
});
