import type {
  PlaybackSessionsRow,
  ProfilesRow,
  UserPreferencesRow,
  UserRoleDb,
  UserStatusDb,
} from "@/types/database";

export type UserRole = UserRoleDb;
export type UserStatus = UserStatusDb;
export type UserProfile = ProfilesRow;
export type UserPreferences = UserPreferencesRow;
export type PlaybackSessionRecord = PlaybackSessionsRow;

export interface UserAccount {
  id: string;
  email: string;
  role: UserRoleDb;
  status: UserStatusDb;
  emailVerifiedAt: string | null;
}

export interface AuthSessionData {
  user: UserAccount;
  profile: ProfilesRow;
  preferences: UserPreferencesRow;
}

export interface PlaybackSessionDTO {
  currentTrackId: string | null;
  queueTrackIds: string[];
  queueIndex: number;
  positionSec: number;
  shuffle: boolean;
  repeatMode: PlaybackSessionsRow["repeat_mode"];
  contextType: string | null;
  contextId: string | null;
  updatedAt: string;
}

export interface ApiSuccess<T, M = Record<string, unknown>> {
  data: T;
  error: null;
  meta?: M;
}

export interface ApiFailure {
  data: null;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}
