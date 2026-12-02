import { useEffect, useMemo, useState } from "react";
import { CURATED_RELEASES } from "@/data/releases-fallback";
import { fetchMussyReleases } from "@/lib/github-releases";
import type { ReleaseEntry, ReleasesResult } from "@/types/release";

export interface UseReleasesState {
  releases: ReleaseEntry[];
  latest: ReleaseEntry;
  loading: boolean;
  source: ReleasesResult["source"];
  totalDownloads: number;
}

export function useReleases(): UseReleasesState {
  const [releases, setReleases] = useState<ReleaseEntry[]>(CURATED_RELEASES);
  const [source, setSource] = useState<ReleasesResult["source"]>("fallback");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchMussyReleases().then((res) => {
      if (!active) return;
      setReleases(res.releases);
      setSource(res.source);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const latest = releases[0] ?? CURATED_RELEASES[0]!;

  const totalDownloads = useMemo(
    () => releases.reduce((sum, r) => sum + r.totalDownloads, 0),
    [releases],
  );

  return {
    releases,
    latest,
    loading,
    source,
    totalDownloads,
  };
}
