import type { PlayerTrack } from "@/types/player";

export interface CuratedArtist {
  name: string;
  avatarUrl: string;
  subtitle: string;
  browseId?: string;
}

export const VIETNAMESE_FEATURED_ARTISTS: CuratedArtist[] = [
  {
    name: "Trúc Nhân",
    browseId: "UCBx7XAGCqXm94yw5RQ9FQPg",
    avatarUrl: "https://yt3.googleusercontent.com/4k2he6M2BWzsw6g2QLSWNGOWlsrOIhHmYE-w-PVEw9BPp0bv4q-Tu1eNCF42qG2n2yRpdpbQfmI9nZ4v=w544-h544-p-l90-rj",
    subtitle: "Ca sĩ / Nhạc sĩ",
  },
  {
    name: "Wxrdie",
    browseId: "UCW76P96SH92v44BsP5N1UAQ",
    avatarUrl: "https://lh3.googleusercontent.com/0PWKWyFhqw0A1XReyVCmYmYDHoAXeZtxqwfPfqlE1hQts38agKif_CrZWMqOX9QCgMaWc0O4b74QIeg=w544-h544-p-l90-rj",
    subtitle: "Rapper / Hip-Hop",
  },
  {
    name: "Sơn Tùng M-TP",
    browseId: "UC3muIvzjhubNpJ4Pn_0kCQw",
    avatarUrl: "https://yt3.googleusercontent.com/S5bQmIrhpUqIIwlSyhi64anj1XAubaCopBgFC8CHmkdpOUtZZFWvVNbACrwLPLObfF3Fy7Z8s-xjhv8=w544-h544-p-l90-rj",
    subtitle: "V-Pop / R&B",
  },
  {
    name: "HIEUTHUHAI",
    browseId: "UC-FbBvrUwI1CmCnurnJlc6Q",
    avatarUrl: "https://lh3.googleusercontent.com/zvVDAiafCFQClD19w9ANrw4hay-sEDDFFFlABXNdUMzprlRu1jnXn4dCGjMhlUqwUIxwH3eP7Q5OUIQ=w544-h544-p-l90-rj",
    subtitle: "Rapper / Ca sĩ",
  },
  {
    name: "Vũ.",
    browseId: "UCtmovuboAb2Yi_bD0wqLP0Q",
    avatarUrl: "https://lh3.googleusercontent.com/IRRuUsYfJEE8cWLXH-thptBytCjrUZNvoQScYnde9EIMgTgOD1kSggrUyBOKDTNH7oLyZUOJlYI6hwo=w544-h544-p-l90-rj",
    subtitle: "Indie Pop / Acoustic",
  },
  {
    name: "Wren Evans",
    browseId: "UCsppqg4lgYAcpa-VMTE9_8Q",
    avatarUrl: "https://yt3.googleusercontent.com/GMSnJUF6_7p5W10tb9wA15hxQ76ID9bjPH1NstBVc_n4Ox0QnbneqN41Nhb4LP_CSp6QRg7bA1iPJxc=w544-h544-p-l90-rj",
    subtitle: "Pop / Electro",
  },
  {
    name: "Grey D",
    browseId: "UCxqXDmjSpeNuScT5OPRZStQ",
    avatarUrl: "https://yt3.googleusercontent.com/OGoVXsNiIH4u2GueffG5olXSQ_-HrHrj-71ju_ceszaGl8_iNNSrqnLYJDjpn7jwsVwUwBBpKQ=w544-h544-l90-rj-dcKVSSjykH",
    subtitle: "Pop / R&B",
  },
  {
    name: "MCK",
    browseId: "UCDRWYq4se6zr4MCLBorlVZg",
    avatarUrl: "https://yt3.googleusercontent.com/2N99jZ4TXKkrxWbUqsDLtVYsTUcEbwRX_-9GGr27dvAREpQaXGZkia9RiW8AKy8p0B7nNheoRjMViYQ0=w544-h544-p-l90-rj",
    subtitle: "Rapper / R&B",
  },
  {
    name: "Hằng ssi",
    browseId: "UCW7oexTLiPLWE-HpKNigDtQ",
    avatarUrl: "https://yt3.googleusercontent.com/gacVP5ZA71GqUzq9QlSBgwlazYPhtoNPnXyqhpCn5cLbKICW8e7y5wZFSmobn4T5IPezkoWIMw=w544-h544-l90-rj",
    subtitle: "Ca sĩ / Ballad",
  },
  {
    name: "SOOBIN",
    browseId: "UCbB39VCJGo7ZASuDAX5vTIA",
    avatarUrl: "https://yt3.googleusercontent.com/Ve6oyP5FC8OdBCBj5FdlTYhwDSUiKromlbdkBVfbwqtjYI1yaNt6nycuGINg0tlOXfWyT2q2HQ=w544-h544-l90-rj",
    subtitle: "R&B / Pop",
  },
  {
    name: "tlinh",
    browseId: "UC1sk5IAQQC3B5fK8CJznIpQ",
    avatarUrl: "https://yt3.googleusercontent.com/feC0pVI-rr-ij3nRp0gXH98mKfKulgZiGqJUiQTUR5_ZvCquwxAXfkQAYUXeg7KCreSkbJN7ha8gvhg=w544-h544-p-l90-rj",
    subtitle: "Hip-Hop / R&B",
  },
  {
    name: "Phương Ly",
    browseId: "UC7UfCmWUlLshxJbf4ojb9oQ",
    avatarUrl: "https://lh3.googleusercontent.com/by3ExwfVe5V9WxTHnxtZH8pzQJWMxxxXeQuGVNMUu1DulFaq0dBWUF_DgaNuQfRS83RJDUP8Ogc_3RXM=w544-h544-p-l90-rj",
    subtitle: "V-Pop",
  },
];

export const GLOBAL_FEATURED_ARTISTS: CuratedArtist[] = [
  {
    name: "The Weeknd",
    browseId: "UClYV6hHlupm_S_ObS1W-DYw",
    avatarUrl: "https://lh3.googleusercontent.com/U-SAmNOu4TynE818gLCfKsuHZ0U5YNEtO9mrjSI9WCCKERs98LzrCal5kajBBTQNwdcisoB2Bn-pHp4=w544-h544-p-l90-rj",
    subtitle: "R&B / Pop",
  },
  {
    name: "Taylor Swift",
    browseId: "UCPC0L1d253x-KuMNwa05TpA",
    avatarUrl: "https://yt3.googleusercontent.com/RCpTA6EXJQyjVFDosWOKa2SMmqkua_lA9mHPDWWciLwgqpZLz-k8rXWRF_367trrQ7up9BUwCbk6kRk=w544-h544-p-l90-rj",
    subtitle: "Pop / Singer-Songwriter",
  },
  {
    name: "Bruno Mars",
    browseId: "UCZn4r7heNOPY-C43YIywnVA",
    avatarUrl: "https://lh3.googleusercontent.com/hnefGBrazRhn4Z92bdSZBUENl40ONjRiVDsmZKZh-WZ2iCKE-2c7KKR7SNcZfzLHoRyB3E6as8L87YA=w544-h544-p-l90-rj",
    subtitle: "Funk / R&B / Pop",
  },
  {
    name: "Billie Eilish",
    browseId: "UCERrDZ8oN0U_n9MphMKERcg",
    avatarUrl: "https://lh3.googleusercontent.com/tQC4rOL6xz6FhmFr0ggQExxyGbYSOsyveXVSnPBh2WjEyIzQ9pMHablLJ-0GlMBrLBlBrbWQGmzrV6KN=w544-h544-p-l90-rj",
    subtitle: "Alt-Pop / Indie",
  },
  {
    name: "Sabrina Carpenter",
    browseId: "UCz51ZodJbYUNfkdPHOjJKKw",
    avatarUrl: "https://lh3.googleusercontent.com/FMh1mOI0ufvUCAkbUM6aUmU5WK7O5PnndyyXKP1-DCEip20SQz5eeYn3lZ29p-ASb-19ZfBVc_NKe5Ko=w544-h544-p-l90-rj",
    subtitle: "Pop",
  },
  {
    name: "Kendrick Lamar",
    browseId: "UCprAFmT0C6O4X0ToEXpeFTQ",
    avatarUrl: "https://yt3.googleusercontent.com/uB8Magh99SvDyT_mcDYeNYxlVZ_F9WN-cJtAFMHw_Q-_N_8y5-uZiay8-EZSKKloNoWxymBzVehSF4PN=w544-h544-p-l90-rj",
    subtitle: "Hip-Hop",
  },
];

function createYouTubeTrack(opts: {
  videoId: string;
  title: string;
  artistName: string;
  albumTitle?: string;
  durationSec: number;
  coverUrl?: string;
}): PlayerTrack {
  const coverUrl =
    opts.coverUrl || `https://i.ytimg.com/vi/${opts.videoId}/hqdefault.jpg`;

  return {
    id: `ext:youtube_embed:${opts.videoId}`,
    slug: `youtube-${opts.videoId}`,
    title: opts.title,
    artistId: opts.artistName,
    artistName: opts.artistName,
    artistBio: null,
    albumId: null,
    albumTitle: opts.albumTitle || `${opts.title} (Single)`,
    durationSec: opts.durationSec,
    coverUrl,
    audioSourceType: "youtube_embed",
    sourceProvider: "youtube_embed",
    licenseType: "youtube_official",
    licenseAttribution: null,
    audioPath: null,
    externalStreamUrl: null,
    externalVideoId: opts.videoId,
    externalId: opts.videoId,
    isDownloadable: false,
    mood: "Trending",
    bpm: null,
  };
}

export const VIETNAMESE_CURATED_TRACKS: PlayerTrack[] = [
  createYouTubeTrack({
    videoId: "OooBom54-hQ",
    title: "Nhẹ Buông",
    artistName: "Hằng ssi",
    albumTitle: "Nhẹ Buông",
    durationSec: 218,
    coverUrl:
      "https://yt3.googleusercontent.com/CBcqwup1xTS5NjPhRrXvVqPylTxomL_OAIZbxqbadJRDDyrzoBhy1GCq-CKfT-0aL28xVfyS0DNHmgnn=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "7u4g483WTzw",
    title: "Đừng Làm Trái Tim Anh Đau",
    artistName: "Sơn Tùng M-TP",
    albumTitle: "Đừng Làm Trái Tim Anh Đau",
    durationSec: 280,
    coverUrl:
      "https://yt3.googleusercontent.com/wnhSwf3pm3Bz5w4HAT-KELF7JBC92oLFgjAl4KTQO4ze46D1DGZqYgTv-UW6QuEmmeE8uBFR-EyMiP8=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "CGkzH3MdlkI",
    title: "Cold Dern",
    artistName: "Wxrdie",
    albumTitle: "TRÁCSTAR",
    durationSec: 247,
    coverUrl:
      "https://yt3.googleusercontent.com/91vZ0OEBrvIC1aVs6VvVMZ_atFZGPe2-WWgn7JQxdF5HXy9unzWFF_foMGjb7rpSbS8FOsQgGH-VNYQ=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "shJdwP7ngu0",
    title: "Mời Em (cùng với Mcee Blue)",
    artistName: "Wxrdie",
    albumTitle: "THE WXRDIES",
    durationSec: 204,
    coverUrl:
      "https://yt3.googleusercontent.com/NSzRsPR-lJxFf4x--RsobZP55TGeTS5rXPu523-LyhYbzfnSDzJb-yDBqrHYzc-olLHgHgPBBoIljPzL=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "TD7hBpbF83s",
    title: "Lạ Lùng",
    artistName: "Vũ.",
    albumTitle: "Lạ Lùng",
    durationSec: 262,
    coverUrl:
      "https://yt3.googleusercontent.com/SgwPoCoMGIVl7b_9Vs221MfFFqwus5Ix2obBSTlf4QbehERfVwfmQeO4kQxhCXPTB5V3f15dedAhXxYy=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "QGRMZW6nxzQ",
    title: "Không Thể Say",
    artistName: "HIEUTHUHAI",
    albumTitle: "Ai Cũng Phải Bắt Đầu Từ Đâu Đó",
    durationSec: 189,
    coverUrl:
      "https://yt3.googleusercontent.com/FVMMVEPKZ0e7jBZG76mu_hNoqZJy-cdRukdE0rb54tNoHZhsgx-AyyG9iw5wxzEpyZZ3L_uCIFm8DVws=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "YyAAvw8Qf2c",
    title: "Từng Quen",
    artistName: "Wren Evans",
    albumTitle: "TỪNG QUEN",
    durationSec: 175,
    coverUrl:
      "https://yt3.googleusercontent.com/Sz8X-Ezj4CRBKQT_O-sYUh555rKVwbiXSC-2cRGDKNBLoubmamHPe5RpYCfbkuaNaysPhdI2nFMrzzIH=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "CBtQ1QJbQYE",
    title: "Vài Câu Nói Có Khiến Người Thay Đổi",
    artistName: "Grey D",
    albumTitle: "vaicaunoicokhiennguoithaydoi",
    durationSec: 226,
    coverUrl:
      "https://yt3.googleusercontent.com/OORftKEC_ridaekY4y9ZWwE3utFkkMD48s9vpHImsob6t65AeIhxirTHmhpi6MEdyi5sfDuuMqI0XRI0ag=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "hpNUnNyR_00",
    title: "Chìm Sâu",
    artistName: "MCK",
    albumTitle: "99%",
    durationSec: 156,
    coverUrl:
      "https://yt3.googleusercontent.com/KBIqnRPfgFdkPTL-jf3a3tYThe5oLEVrgSfpuu-QEiKYTMOKUyqe9BqC4qM4MeqEN32hDQqzn_pLkZWP=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "Kx4dmjbOaSU",
    title: "Giá Như",
    artistName: "SOOBIN",
    albumTitle: "BẬT NÓ LÊN",
    durationSec: 224,
    coverUrl:
      "https://yt3.googleusercontent.com/BWWPHwXfVgu04ps_1LcrhywXxNj9CrC9CQXiF7HvHnc1hTNj7BuKQ21CHgZPw2vPdIH-bEbBYb6fTISnUw=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "oNEhUrDZ1Nw",
    title: "Anh Là Ngoại Lệ Của Em",
    artistName: "Phương Ly",
    albumTitle: "Anh Là Ngoại Lệ Của Em",
    durationSec: 189,
    coverUrl:
      "https://yt3.googleusercontent.com/jlda5BlJrebhzFL6gjoB2fXhffY74xCcKFwcWChSJ_h8t41j3uR1qaXvaLqMv3MemIzbAngmcw-G9Ziq=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "2CesYQGWCfA",
    title: "Bí Kíp Sinh Tồn Cho Trái Tim Tan Vỡ",
    artistName: "Trúc Nhân",
    albumTitle: "Tân Mùi",
    durationSec: 272,
    coverUrl:
      "https://yt3.googleusercontent.com/VOdtZr-ACBraaXwIjcjjVhKRUF6cqOSFLW7x1IpB1jVM1jFZZrbIL-IfgQdNuiFYdfs4UNV12lwFbKyx=w544-h544-l90-rj",
  }),
];

export const GLOBAL_CURATED_TRACKS: PlayerTrack[] = [
  createYouTubeTrack({
    videoId: "J7p4bzqLvCw",
    title: "Blinding Lights",
    artistName: "The Weeknd",
    albumTitle: "After Hours",
    durationSec: 202,
    coverUrl:
      "https://yt3.googleusercontent.com/R_cjQK3wwLPEzri1jerx-79zgzGocoKvwGU3NMONaTsaMM0Idd641pfB8r5jgfpn6I8JAoFtf9RBIcI=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "DlFXDl_ROAM",
    title: "Die With A Smile",
    artistName: "Lady Gaga & Bruno Mars",
    albumTitle: "MAYHEM",
    durationSec: 252,
    coverUrl:
      "https://yt3.googleusercontent.com/RFK4wHeGqwI3DndbARbRJB21IC0TcmqnrlyjxYK7T-nC8wlIVbfxNaCIFKNvSpchDKmYyVLe1RN36w=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "WKZO-CWeOVA",
    title: "BIRDS OF A FEATHER",
    artistName: "Billie Eilish",
    albumTitle: "HIT ME HARD AND SOFT",
    durationSec: 211,
    coverUrl:
      "https://yt3.googleusercontent.com/mXJjWX4E6Gpr03CUYl18PdVXlczmoL2Tm-LEBGafIr_8smlHnl8AHniJu0_7Y80e-aeloJxcryQQx0ZJ=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "aC9HkZW2hZk",
    title: "Cruel Summer",
    artistName: "Taylor Swift",
    albumTitle: "Lover",
    durationSec: 179,
    coverUrl:
      "https://yt3.googleusercontent.com/OhxDTHQOQzSrcdgH9hzqzp1v22GYDE-QKnkryvCeq4ddx-3K3_c8oDXN0E6NvHlMn1q4XV59aHr0oL4f=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "kIft-LUHHVA",
    title: "Espresso",
    artistName: "Sabrina Carpenter",
    albumTitle: "Short n' Sweet",
    durationSec: 176,
    coverUrl:
      "https://yt3.googleusercontent.com/bTWlZSenrOAYgH4r6NAzyDraWQR_wLl3OuRexJ_8h3NZUVHEilRSzUmKNa9YMOFSVcF0YtOuzKdXrt2UHg=w544-h544-l90-rj",
  }),
  createYouTubeTrack({
    videoId: "phLb_SoPBlA",
    title: "Not Like Us",
    artistName: "Kendrick Lamar",
    albumTitle: "Not Like Us",
    durationSec: 275,
    coverUrl:
      "https://yt3.googleusercontent.com/8qk3C_zpd2FXHVN8BpMBFL6h9J5BlKlbcKOlvDMvIgBWBsAblDoTjU98RGbFH9DxtnN1X5zRzc9sSvWr=w544-h544-l90-rj",
  }),
];
