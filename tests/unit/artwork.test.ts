import { describe, expect, it } from "vitest";
import {
  getAmbientCoverUrl,
  getArtworkFallbackUrl,
  upgradeArtworkUrl,
} from "@/lib/utils/artwork";

describe("artwork URL upgrader & fallback chain", () => {
  it("upgrades low-res YouTube Music lh3 square thumbnails (w60/w120/w226) to w800-h800", () => {
    expect(
      upgradeArtworkUrl(
        "https://lh3.googleusercontent.com/abc123=w120-h120-l90-rj",
      ),
    ).toBe("https://lh3.googleusercontent.com/abc123=w800-h800-l90-rj");

    expect(
      upgradeArtworkUrl(
        "https://lh3.googleusercontent.com/abc123=w60-h60-s-l90-rj",
      ),
    ).toBe("https://lh3.googleusercontent.com/abc123=w800-h800-s-l90-rj");

    expect(
      upgradeArtworkUrl(
        "https://yt3.googleusercontent.com/xyz999=w226-h226-l90-rj",
      ),
    ).toBe("https://yt3.googleusercontent.com/xyz999=w800-h800-l90-rj");
  });

  it("preserves aspect ratio for wide artist banners and 16:9 video thumbnails", () => {
    expect(
      upgradeArtworkUrl(
        "https://lh3.googleusercontent.com/banner1=w544-h226-p-l90-rj",
        { mode: "banner" },
      ),
    ).toBe("https://lh3.googleusercontent.com/banner1=w1600-h665-p-l90-rj");

    expect(
      upgradeArtworkUrl(
        "https://lh3.googleusercontent.com/mvthumb=w120-h68-l90-rj",
      ),
    ).toBe("https://lh3.googleusercontent.com/mvthumb=w800-h453-l90-rj");
  });

  it("upgrades Google =s88-c avatars to =s544-c", () => {
    expect(
      upgradeArtworkUrl(
        "https://yt3.ggpht.com/avatar1=s88-c-k-c0x00ffffff-no-rj",
        { mode: "avatar" },
      ),
    ).toBe("https://yt3.ggpht.com/avatar1=s544-c-k-c0x00ffffff-no-rj");
  });

  it("downsizes covers for blurred ambient backdrops to save GPU VRAM", () => {
    expect(
      getAmbientCoverUrl(
        "https://lh3.googleusercontent.com/abc123=w800-h800-l90-rj",
      ),
    ).toBe("https://lh3.googleusercontent.com/abc123=w226-h226-l90-rj");

    expect(
      getAmbientCoverUrl("https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg"),
    ).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  });

  it("upgrades i.ytimg.com thumbnails cleanly (stripping signed sqp) and provides step-down fallbacks", () => {
    const upgraded = upgradeArtworkUrl(
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg?sqp=-oaymwEWCJADEOAB&rs=AOn4CLAbc",
    );
    expect(upgraded).toBe(
      "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
    );

    const step1 = getArtworkFallbackUrl(upgraded);
    expect(step1).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/sddefault.jpg");

    const step2 = getArtworkFallbackUrl(step1);
    expect(step2).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");

    expect(getArtworkFallbackUrl(step2)).toBeNull();
  });

  it("upgrades mzstatic iTunes artwork from 100x100bb to 800x800bb", () => {
    expect(
      upgradeArtworkUrl(
        "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/aa/bb/cc/100x100bb.jpg",
      ),
    ).toBe(
      "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/aa/bb/cc/800x800bb.jpg",
    );
  });

  it("resizes small card/row thumbnails cleanly in thumb mode and uses hqdefault for ytimg", () => {
    expect(
      upgradeArtworkUrl(
        "https://lh3.googleusercontent.com/abc123=w120-h120-l90-rj",
        { mode: "thumb" },
      ),
    ).toBe("https://lh3.googleusercontent.com/abc123=w360-h360-l90-rj");

    expect(
      upgradeArtworkUrl(
        "https://lh3.googleusercontent.com/abc123=w800-h800-l90-rj",
        { mode: "thumb", size: 160 },
      ),
    ).toBe("https://lh3.googleusercontent.com/abc123=w160-h160-l90-rj");

    expect(
      upgradeArtworkUrl(
        "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg",
        { mode: "thumb" },
      ),
    ).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  });

  it("rejects unsafe URLs like javascript: and http:", () => {
    expect(upgradeArtworkUrl("http://example.com/a.jpg")).toBeNull();
    expect(upgradeArtworkUrl("javascript:alert(1)")).toBeNull();
    expect(upgradeArtworkUrl(null)).toBeNull();
  });
});
