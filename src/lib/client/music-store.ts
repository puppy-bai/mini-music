"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { MiniMaxRuntimeConfig } from "@/lib/minimax/types";

export type TrackItem = {
  id: string;
  title: string;
  audioUrl: string;
  lyrics?: string;
  favorite: boolean;
  source: "ai" | "local";
  createdAt: number;
};

export type PlaylistItem = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
};

export type PlayMode = "list" | "single" | "shuffle";
const EMPTY_TRACKS: TrackItem[] = [];
const EMPTY_PLAYLISTS: PlaylistItem[] = [];
const EMPTY_QUEUE: string[] = [];
const sessionStorageFallback = new Map<string, string>();

export const defaultConfig: MiniMaxRuntimeConfig = {
  apiKey: "",
  baseUrl: "https://api.minimaxi.com",
  musicModel: "music-2.6",
  lyricsModel: "lyrics_generation",
  musicGenerationPath: "/v1/music_generation",
  musicQueryPath: "/v1/query/music_generation",
  lyricsGenerationPath: "/v1/lyrics_generation",
};

const DEFAULT_MAX_RAW_LENGTH = 1024 * 1024 * 2;

function defaultSnapshotValue() {
  return "__DEFAULT__";
}

function readStorageItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return sessionStorageFallback.get(key) ?? null;
  }
}

function writeStorageItem(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, value);
    sessionStorageFallback.delete(key);
    return true;
  } catch {
    // Fallback to in-memory session storage when browser blocks localStorage.
    sessionStorageFallback.set(key, value);
    return true;
  }
}

function removeStorageItem(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // localStorage may be unavailable in some browser contexts
  }
  sessionStorageFallback.delete(key);
}

function normalizeStoredValue<T>(fallback: T, parsed: unknown): T {
  if (Array.isArray(fallback)) return (Array.isArray(parsed) ? parsed : fallback) as T;
  if (typeof fallback === "object" && fallback !== null && typeof parsed === "object" && parsed !== null) {
    return { ...(fallback as object), ...(parsed as object) } as T;
  }
  if (typeof parsed === typeof fallback) return parsed as T;
  return fallback;
}

function sanitizeText(value: unknown, fallback = "", maxLength = 300): string {
  if (typeof value !== "string") return fallback;
  return value.slice(0, maxLength);
}

function sanitizeTrackList(value: unknown): TrackItem[] {
  if (!Array.isArray(value)) return [];
  const dedup = new Set<string>();
  const next: TrackItem[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<TrackItem>;
    const id = sanitizeText(row.id, "", 120);
    const title = sanitizeText(row.title, "未命名音乐", 120);
    const audioUrl = sanitizeText(row.audioUrl, "", 2048);
    if (!id || !audioUrl || dedup.has(id)) continue;
    dedup.add(id);
    next.push({
      id,
      title,
      audioUrl,
      lyrics: sanitizeText(row.lyrics, "", 8000) || undefined,
      favorite: Boolean(row.favorite),
      source: row.source === "local" ? "local" : "ai",
      createdAt:
        typeof row.createdAt === "number" && Number.isFinite(row.createdAt)
          ? row.createdAt
          : Date.now(),
    });
    if (next.length >= 300) break;
  }
  return next;
}

function sanitizePlaylistsValue(value: unknown): PlaylistItem[] {
  if (!Array.isArray(value)) return [];
  const dedup = new Set<string>();
  const next: PlaylistItem[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<PlaylistItem>;
    const id = sanitizeText(row.id, "", 120);
    const name = sanitizeText(row.name, "未命名歌单", 80);
    if (!id || dedup.has(id)) continue;
    dedup.add(id);
    next.push({
      id,
      name,
      trackIds: Array.isArray(row.trackIds)
        ? row.trackIds
            .filter((v): v is string => typeof v === "string" && v.length > 0)
            .slice(0, 500)
        : [],
      createdAt:
        typeof row.createdAt === "number" && Number.isFinite(row.createdAt)
          ? row.createdAt
          : Date.now(),
    });
    if (next.length >= 120) break;
  }
  return next;
}

function sanitizeConfigValue(value: unknown): MiniMaxRuntimeConfig {
  if (!value || typeof value !== "object") return defaultConfig;
  const row = value as Partial<MiniMaxRuntimeConfig>;
  return {
    apiKey: sanitizeText(row.apiKey, "", 300),
    baseUrl: sanitizeText(row.baseUrl, defaultConfig.baseUrl, 200),
    musicModel: sanitizeText(row.musicModel, defaultConfig.musicModel, 80),
    lyricsModel: sanitizeText(row.lyricsModel, defaultConfig.lyricsModel, 80),
    musicGenerationPath: sanitizeText(
      row.musicGenerationPath,
      defaultConfig.musicGenerationPath,
      200,
    ),
    musicQueryPath: sanitizeText(row.musicQueryPath, defaultConfig.musicQueryPath, 200),
    lyricsGenerationPath: sanitizeText(
      row.lyricsGenerationPath,
      defaultConfig.lyricsGenerationPath,
      200,
    ),
  };
}

type PersistentOptions<T> = {
  sanitize?: (value: unknown) => T;
  maxRawLength?: number;
};

export function createId(prefix: string) {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function requestPlayTrack(trackId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("music:play-track", { detail: { trackId } }));
}

export function requestPlayDirect(track: {
  id?: string;
  title: string;
  audioUrl: string;
  lyrics?: string;
  createdAt?: number;
}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("music:play-direct", { detail: { track } }));
}

export function usePersistentJson<T>(key: string, fallback: T, options?: PersistentOptions<T>) {
  const eventName = `persist:${key}`;
  const DEFAULT = defaultSnapshotValue();
  const sanitize = options?.sanitize;
  const maxRawLength = options?.maxRawLength ?? DEFAULT_MAX_RAW_LENGTH;

  const safeNormalize = useCallback(
    (parsed: unknown): T => {
      const normalized = sanitize ? sanitize(parsed) : normalizeStoredValue(fallback, parsed);
      if (normalized === undefined || normalized === null) return fallback;
      return normalized;
    },
    [fallback, sanitize],
  );

  const subscribe = (onStoreChange: () => void) => {
    if (typeof window === "undefined") return () => {};
    window.addEventListener("storage", onStoreChange);
    window.addEventListener(eventName, onStoreChange);
    return () => {
      window.removeEventListener("storage", onStoreChange);
      window.removeEventListener(eventName, onStoreChange);
    };
  };

  const getSnapshot = () => {
    if (typeof window === "undefined") return DEFAULT;
    const raw = readStorageItem(key);
    if (raw === null) return DEFAULT;
    if (raw.length > maxRawLength) {
      removeStorageItem(key);
      return DEFAULT;
    }
    return raw;
  };

  const snapshot = useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT);

  const value = useMemo<T>(() => {
    if (snapshot === DEFAULT) return fallback;
    try {
      const parsed = JSON.parse(snapshot) as unknown;
      return safeNormalize(parsed);
    } catch {
      return fallback;
    }
  }, [snapshot, fallback, DEFAULT, safeNormalize]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (snapshot === DEFAULT) return;
    if (snapshot.length > maxRawLength) {
      removeStorageItem(key);
      window.dispatchEvent(new Event(eventName));
      return;
    }
    try {
      const parsed = JSON.parse(snapshot) as unknown;
      const safeRaw = JSON.stringify(safeNormalize(parsed));
      if (safeRaw !== snapshot) {
        if (writeStorageItem(key, safeRaw)) {
          window.dispatchEvent(new Event(eventName));
        }
      }
    } catch {
      removeStorageItem(key);
      window.dispatchEvent(new Event(eventName));
    }
  }, [snapshot, DEFAULT, maxRawLength, key, eventName, safeNormalize]);

  const setValue = (next: T | ((prev: T) => T)) => {
    if (typeof window === "undefined") return;
    let current = fallback;
    const raw = readStorageItem(key);
    if (raw !== null) {
      if (raw.length > maxRawLength) {
        removeStorageItem(key);
      } else {
        try {
          current = safeNormalize(JSON.parse(raw) as unknown);
        } catch {
          current = fallback;
        }
      }
    }
    const computed = typeof next === "function" ? (next as (p: T) => T)(current) : next;
    const safeComputed = safeNormalize(computed);
    const nextRaw = JSON.stringify(safeComputed);
    if (raw === nextRaw) return;
    if (writeStorageItem(key, nextRaw)) {
      window.dispatchEvent(new Event(eventName));
    }
  };

  return [value, setValue] as const;
}

export function useMusicStore() {
  const [config, setConfig] = usePersistentJson<MiniMaxRuntimeConfig>(
    "minimax-web-config-v3",
    defaultConfig,
    { sanitize: sanitizeConfigValue, maxRawLength: 1024 * 50 },
  );
  const [library, setLibrary] = usePersistentJson<TrackItem[]>("minimax-library-v1", EMPTY_TRACKS, {
    sanitize: sanitizeTrackList,
    maxRawLength: 1024 * 1024 * 2,
  });
  const [playlists, setPlaylists] = usePersistentJson<PlaylistItem[]>(
    "minimax-playlists-v1",
    EMPTY_PLAYLISTS,
    { sanitize: sanitizePlaylistsValue, maxRawLength: 1024 * 512 },
  );
  const [currentTrackId, setCurrentTrackId] = usePersistentJson<string>(
    "minimax-current-track-v1",
    "",
    { sanitize: (v) => sanitizeText(v, "", 120), maxRawLength: 1024 * 8 },
  );
  const [activePlaylistId, setActivePlaylistId] = usePersistentJson<string>(
    "minimax-active-playlist-v1",
    "",
    { sanitize: (v) => sanitizeText(v, "", 120), maxRawLength: 1024 * 8 },
  );
  const [queueIds, setQueueIds] = usePersistentJson<string[]>("minimax-queue-v1", EMPTY_QUEUE, {
    sanitize: (v) =>
      Array.isArray(v)
        ? v.filter((item): item is string => typeof item === "string" && item.length > 0).slice(0, 500)
        : [],
    maxRawLength: 1024 * 256,
  });
  const [playMode, setPlayMode] = usePersistentJson<PlayMode>("minimax-play-mode-v1", "list", {
    sanitize: (v) => (v === "single" || v === "shuffle" ? v : "list"),
    maxRawLength: 1024 * 2,
  });

  return {
    config,
    setConfig,
    library,
    setLibrary,
    playlists,
    setPlaylists,
    currentTrackId,
    setCurrentTrackId,
    activePlaylistId,
    setActivePlaylistId,
    queueIds,
    setQueueIds,
    playMode,
    setPlayMode,
  };
}
