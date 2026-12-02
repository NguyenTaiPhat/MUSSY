export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type TableDef<Row, Insert = Partial<Row>, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type UserRoleDb = "user" | "admin";
export type UserStatusDb = "active" | "suspended";
export type SourceProviderDb =
  | "admin_upload"
  | "cc0_seed"
  | "audius"
  | "archive_org"
  | "jamendo"
  | "youtube_embed";
export type AudioSourceTypeDb =
  | "supabase_storage"
  | "external_licensed"
  | "youtube_embed";
export type LicenseTypeDb =
  | "owned"
  | "cc0"
  | "cc_by"
  | "cc_by_sa"
  | "public_domain"
  | "licensed"
  | "youtube_official";
export type RightsStatusDb = "pending" | "verified" | "revoked";
export type PublishStatusDb = "draft" | "published" | "archived";
export type RepeatModeDb = "off" | "all" | "one";

export type UsersRow = {
  id: string;
  email: string;
  role: UserRoleDb;
  status: UserStatusDb;
  email_verified_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ProfilesRow = {
  id: string;
  user_id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
  updated_at: string;
};

export type ArtistsRow = {
  id: string;
  slug: string;
  name: string;
  bio: string | null;
  avatar_url: string | null;
  banner_url: string | null;
  is_verified: boolean;
  total_plays: number;
  follower_count: number;
  source_provider: SourceProviderDb;
  external_id: string | null;
  created_at: string;
  updated_at: string;
};

export type AlbumsRow = {
  id: string;
  slug: string;
  artist_id: string;
  title: string;
  album_type: "album" | "single" | "ep" | "compilation";
  cover_url: string | null;
  release_date: string | null;
  release_year: number | null;
  description: string | null;
  status: PublishStatusDb;
  is_featured: boolean;
  source_provider: SourceProviderDb;
  external_id: string | null;
  created_at: string;
  updated_at: string;
};

export type TracksRow = {
  id: string;
  slug: string;
  title: string;
  artist_id: string;
  album_id: string | null;
  track_number: number;
  disc_number: number;
  duration_sec: number;
  cover_url: string | null;
  mood: string | null;
  bpm: number | null;
  is_explicit: boolean;
  audio_source_type: AudioSourceTypeDb;
  audio_path: string | null;
  external_stream_url: string | null;
  external_video_id: string | null;
  external_id: string | null;
  mime_type: string | null;
  file_size_bytes: number | null;
  license_type: LicenseTypeDb;
  license_attribution: string | null;
  source_provider: SourceProviderDb;
  rights_status: RightsStatusDb;
  is_downloadable: boolean;
  is_trending: boolean;
  is_featured: boolean;
  play_count: number;
  like_count: number;
  status: PublishStatusDb;
  created_at: string;
  updated_at: string;
};

export type GenresRow = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  color_hex: string;
  cover_url: string | null;
  sort_order: number;
};

export type TrackGenresRow = {
  track_id: string;
  genre_id: string;
};

export type PlaylistsRow = {
  id: string;
  owner_id: string;
  share_slug: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  is_public: boolean;
  is_curated: boolean;
  is_flagged: boolean;
  moderation_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type PlaylistTracksRow = {
  id: string;
  playlist_id: string;
  track_id: string;
  added_by: string | null;
  position: number;
  added_at: string;
};

export type UserTrackLinkRow = {
  user_id: string;
  track_id: string;
  created_at: string;
};

export type FollowedArtistsRow = {
  user_id: string;
  artist_id: string;
  created_at: string;
};

export type SavedAlbumsRow = {
  user_id: string;
  album_id: string;
  created_at: string;
};

export type LyricsRow = {
  id: string;
  track_id: string;
  format: "plain" | "lrc";
  plain_text: string | null;
  synced_lines: Json;
  language: string;
  source_provider: "manual" | "lrclib";
  external_lrclib_id: number | null;
  is_instrumental: boolean;
  rights_attribution: string | null;
  updated_at: string;
};

export type ListeningHistoryRow = {
  id: string;
  user_id: string;
  track_id: string;
  context_type: string | null;
  context_id: string | null;
  play_count: number;
  last_played_at: string;
};

export type ListeningEventsRow = {
  id: string;
  user_id: string | null;
  track_id: string;
  event_type: "start" | "progress" | "complete" | "skip";
  played_ms: number;
  duration_ms: number;
  completion_rate: number | null;
  context_type: string | null;
  context_id: string | null;
  created_at: string;
};

export type UserPreferencesRow = {
  user_id: string;
  theme: "dark" | "light";
  crossfade_seconds: number;
  gapless_enabled: boolean;
  autoplay_enabled: boolean;
  volume: number;
  is_muted: boolean;
  preferred_genre_ids: string[];
  updated_at: string;
};

export type PlaybackSessionsRow = {
  user_id: string;
  current_track_id: string | null;
  queue_track_ids: Json;
  queue_index: number;
  position_sec: number;
  shuffle: boolean;
  repeat_mode: RepeatModeDb;
  context_type: string | null;
  context_id: string | null;
  updated_at: string;
};

export type EditorialBannersRow = {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string;
  cta_label: string | null;
  target_type: "album" | "playlist" | "artist" | "track" | "url" | null;
  target_id: string | null;
  target_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type HomeSectionsRow = {
  id: string;
  slug: string;
  title: string;
  section_kind: "curated_tracks" | "curated_albums" | "curated_playlists" | "mood" | "genre";
  config: Json;
  sort_order: number;
  is_visible: boolean;
  updated_at: string;
};

export type SearchHistoryRow = {
  id: string;
  user_id: string;
  query: string;
  created_at: string;
};

export interface Database {
  __InternalSupabase: {
    PostgrestVersion: "12";
  };
  public: {
    Tables: {
      users: TableDef<UsersRow>;
      profiles: TableDef<ProfilesRow>;
      artists: TableDef<ArtistsRow>;
      albums: TableDef<AlbumsRow>;
      tracks: TableDef<TracksRow>;
      genres: TableDef<GenresRow>;
      track_genres: TableDef<TrackGenresRow>;
      playlists: TableDef<PlaylistsRow>;
      playlist_tracks: TableDef<PlaylistTracksRow>;
      liked_songs: TableDef<UserTrackLinkRow>;
      followed_artists: TableDef<FollowedArtistsRow>;
      saved_albums: TableDef<SavedAlbumsRow>;
      lyrics: TableDef<LyricsRow>;
      listening_history: TableDef<ListeningHistoryRow>;
      listening_events: TableDef<ListeningEventsRow>;
      user_preferences: TableDef<UserPreferencesRow>;
      playback_sessions: TableDef<PlaybackSessionsRow>;
      editorial_banners: TableDef<EditorialBannersRow>;
      home_sections: TableDef<HomeSectionsRow>;
      search_history: TableDef<SearchHistoryRow>;
    };
    Views: Record<string, never>;
    Functions: {
      is_admin: { Args: Record<string, never>; Returns: boolean };
      is_active_user: { Args: Record<string, never>; Returns: boolean };
    };
  };
}
