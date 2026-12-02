import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

const PUBLIC_DIR = path.join(process.cwd(), "public");

describe("PWA Manifest and Icons", () => {
  it("exposes valid standalone manifest with distinct any and maskable icons", () => {
    const data = manifest();

    expect(data.name).toBe("Mussy");
    expect(data.short_name).toBe("Mussy");
    expect(data.start_url).toBe("/");
    expect(data.display).toBe("standalone");
    expect(data.background_color).toBe("#141415");
    expect(data.theme_color).toBe("#141415");

    const icons = data.icons ?? [];
    expect(icons.length).toBeGreaterThanOrEqual(3);
    expect(icons.some((i) => i.sizes === "192x192" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "any")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable")).toBe(true);

    for (const icon of icons) {
      const filePath = path.join(PUBLIC_DIR, icon.src.replace(/^\//, ""));
      expect(fs.existsSync(filePath)).toBe(true);
    }
  });

  it("ships apple-touch-icon, logo.svg, icon-32.png, and service worker sw.js", () => {
    expect(fs.existsSync(path.join(PUBLIC_DIR, "apple-touch-icon.png"))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, "logo.svg"))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, "icons", "icon-32.png"))).toBe(true);
    expect(fs.existsSync(path.join(PUBLIC_DIR, "sw.js"))).toBe(true);
  });
});
