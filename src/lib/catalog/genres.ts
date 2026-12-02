export interface GenreItem {
  id: string;
  slug: string;
  name: string;
  color_hex: string;
  sort_order: number;
}

export const SEED_GENRES: GenreItem[] = [
  { id: "33333333-3333-4333-8333-333333333301", slug: "ambient", name: "Ambient", color_hex: "#FF6B3D", sort_order: 1 },
  { id: "33333333-3333-4333-8333-333333333302", slug: "lofi", name: "Lo-Fi", color_hex: "#E5A048", sort_order: 2 },
  { id: "33333333-3333-4333-8333-333333333303", slug: "synthwave", name: "Synthwave", color_hex: "#4CC38A", sort_order: 3 },
  { id: "33333333-3333-4333-8333-333333333304", slug: "electronic", name: "Electronic", color_hex: "#60A5FA", sort_order: 4 },
  { id: "33333333-3333-4333-8333-333333333305", slug: "instrumental", name: "Instrumental", color_hex: "#A1A1A6", sort_order: 5 },
  { id: "33333333-3333-4333-8333-333333333306", slug: "focus", name: "Deep Focus", color_hex: "#38BDF8", sort_order: 6 },
  { id: "33333333-3333-4333-8333-333333333307", slug: "downtempo", name: "Downtempo", color_hex: "#FB7185", sort_order: 7 },
  { id: "33333333-3333-4333-8333-333333333308", slug: "acoustic", name: "Acoustic", color_hex: "#34D399", sort_order: 8 },
];
