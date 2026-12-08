const GITHUB_OWNER = "NguyenTaiPhat";
const GITHUB_REPO = "MUSSY";
const RELEASES_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases?per_page=50`;
const RELEASES_ATOM_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases.atom`;
const LATEST_JSON_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/latest.json`;
const RELEASE_DOWNLOAD_BASE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download`;
const RELEASE_TAG_BASE = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/tag`;
const REQUEST_TIMEOUT_MS = 6000;

export interface ProxyReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
  download_count: number;
}

export interface ProxyReleaseItem {
  tag_name: string;
  name: string | null;
  body: string | null;
  html_url: string;
  published_at: string;
  draft: boolean;
  prerelease: boolean;
  assets: ProxyReleaseAsset[];
}

export interface TauriLatestJson {
  version?: string;
  notes?: string;
  pub_date?: string;
  platforms?: Record<
    string,
    {
      url?: string;
      signature?: string;
    }
  >;
}

function decodeHtmlEntities(input: string): string {
  // Decode &lt;/&gt;/&quot;/&#39;/&nbsp; first, then &amp; (handles double-encoded &amp;amp; safely)
  let out = input
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");

  // One second pass in case original Atom XML double-encoded entities like &amp;lt; or &amp;amp;
  out = out
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");

  return out;
}

function htmlContentToMarkdown(rawHtml: string): string {
  const decoded = decodeHtmlEntities(rawHtml);
  return decoded
    .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, "\n### $1\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractTagContent(block: string, tagName: string): string {
  const match = block.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, "i"));
  return match ? match[1]!.trim() : "";
}

function buildStandardAssets(
  tag: string,
  latestJson?: TauriLatestJson | null,
): ProxyReleaseAsset[] {
  const version = tag.replace(/^v/i, "");
  let exeUrl = `${RELEASE_DOWNLOAD_BASE}/${tag}/Mussy_${version}_x64-setup.exe`;
  let msiUrl = `${RELEASE_DOWNLOAD_BASE}/${tag}/Mussy_${version}_x64_en-US.msi`;

  if (latestJson?.version && `v${latestJson.version.replace(/^v/i, "")}` === tag) {
    const nsisUrl = latestJson.platforms?.["windows-x86_64-nsis"]?.url;
    const msiPlatformUrl =
      latestJson.platforms?.["windows-x86_64-msi"]?.url ??
      latestJson.platforms?.["windows-x86_64"]?.url;
    if (nsisUrl && nsisUrl.toLowerCase().endsWith(".exe")) {
      exeUrl = nsisUrl;
    }
    if (msiPlatformUrl && msiPlatformUrl.toLowerCase().endsWith(".msi")) {
      msiUrl = msiPlatformUrl;
    }
  }

  return [
    {
      name: `Mussy_${version}_x64-setup.exe`,
      browser_download_url: exeUrl,
      size: 0,
      download_count: 0,
    },
    {
      name: `Mussy_${version}_x64_en-US.msi`,
      browser_download_url: msiUrl,
      size: 0,
      download_count: 0,
    },
  ];
}

export function parseReleasesAtom(
  xml: string,
  latestJson?: TauriLatestJson | null,
): ProxyReleaseItem[] {
  const items: ProxyReleaseItem[] = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(xml)) !== null) {
    const block = match[1]!;
    const idRaw = extractTagContent(block, "id");
    const linkMatch = block.match(/<link[^>]+href="([^"]+)"/i);
    const htmlUrl = linkMatch?.[1]?.trim() ?? "";

    const idTagMatch = idRaw.match(/Repository\/\d+\/(v[^<\s]+)/i);
    const urlTagMatch = htmlUrl.match(/\/releases\/tag\/(v[^/?#\s]+)/i);
    const rawTag = idTagMatch?.[1] ?? urlTagMatch?.[1] ?? "";
    if (!rawTag) continue;

    const tag = rawTag.startsWith("v") ? rawTag : `v${rawTag}`;
    const title = decodeHtmlEntities(extractTagContent(block, "title")) || `Mussy ${tag}`;
    const updated = extractTagContent(block, "updated") || new Date().toISOString();
    const contentRaw = extractTagContent(block, "content");
    let body = contentRaw ? htmlContentToMarkdown(contentRaw) : "";

    if (
      !body &&
      latestJson?.version &&
      `v${latestJson.version.replace(/^v/i, "")}` === tag &&
      latestJson.notes
    ) {
      body = latestJson.notes;
    }

    items.push({
      tag_name: tag,
      name: title,
      body: body || null,
      html_url: htmlUrl || `${RELEASE_TAG_BASE}/${tag}`,
      published_at: updated,
      draft: false,
      prerelease: false,
      assets: buildStandardAssets(tag, latestJson),
    });
  }

  if (latestJson?.version) {
    const cleanVer = latestJson.version.replace(/^v/i, "");
    const latestTag = `v${cleanVer}`;
    const alreadyPresent = items.some(
      (item) => item.tag_name.toLowerCase() === latestTag.toLowerCase(),
    );

    if (!alreadyPresent) {
      items.unshift({
        tag_name: latestTag,
        name: `Mussy ${latestTag}`,
        body: latestJson.notes ?? null,
        html_url: `${RELEASE_TAG_BASE}/${latestTag}`,
        published_at: latestJson.pub_date || new Date().toISOString(),
        draft: false,
        prerelease: false,
        assets: buildStandardAssets(latestTag, latestJson),
      });
    }
  }

  return items;
}

async function fetchWithTimeout(
  url: string,
  headers: Record<string, string>,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { headers, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET(): Promise<Response> {
  const apiHeaders: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "mussy-landing-vercel",
  };
  const token = typeof process !== "undefined" ? process.env?.GITHUB_TOKEN : undefined;
  if (token) {
    apiHeaders.Authorization = `Bearer ${token}`;
  }

  try {
    const apiRes = await fetchWithTimeout(RELEASES_API_URL, apiHeaders);
    if (apiRes.ok) {
      const raw = (await apiRes.json()) as ProxyReleaseItem[];
      if (Array.isArray(raw) && raw.length > 0) {
        return Response.json(
          { source: "github-api", releases: raw },
          {
            headers: {
              "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
            },
          },
        );
      }
    }
  } catch {
    // Fall through to zero-rate-limit Atom + latest.json fallback
  }

  const [atomResult, latestResult] = await Promise.allSettled([
    fetchWithTimeout(RELEASES_ATOM_URL, {
      Accept: "application/atom+xml, application/xml, text/xml",
      "User-Agent": "mussy-landing-vercel",
    }),
    fetchWithTimeout(LATEST_JSON_URL, {
      Accept: "application/json",
      "User-Agent": "mussy-landing-vercel",
    }),
  ]);

  let atomXml = "";
  if (atomResult.status === "fulfilled" && atomResult.value.ok) {
    atomXml = await atomResult.value.text();
  }

  let latestJson: TauriLatestJson | null = null;
  if (latestResult.status === "fulfilled" && latestResult.value.ok) {
    try {
      latestJson = (await latestResult.value.json()) as TauriLatestJson;
    } catch {
      latestJson = null;
    }
  }

  const parsed = parseReleasesAtom(atomXml, latestJson);
  if (parsed.length > 0) {
    return Response.json(
      { source: "github-atom", releases: parsed },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
        },
      },
    );
  }

  return Response.json(
    { source: "unavailable", releases: [] },
    {
      status: 502,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
