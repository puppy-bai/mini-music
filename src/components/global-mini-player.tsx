"use client";

import { ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PlayMode, TrackItem, createId, useMusicStore } from "@/lib/client/music-store";

function cycleMode(mode: PlayMode): PlayMode {
  if (mode === "list") return "single";
  if (mode === "single") return "shuffle";
  return "list";
}

function modeLabel(mode: PlayMode): string {
  if (mode === "list") return "列表循环";
  if (mode === "single") return "单曲循环";
  return "随机播放";
}

function isTypingElement(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || el.isContentEditable;
}

function Icon({
  children,
  viewBox = "0 0 24 24",
}: {
  children: ReactNode;
  viewBox?: string;
}) {
  return (
    <svg viewBox={viewBox} className="mini-icon" aria-hidden="true">
      {children}
    </svg>
  );
}

function buildCoverGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash << 5) - hash + seed.charCodeAt(i);
  const h1 = Math.abs(hash) % 360;
  const h2 = (h1 + 60) % 360;
  const h3 = (h1 + 140) % 360;
  return `linear-gradient(135deg, hsl(${h1} 90% 72%), hsl(${h2} 88% 66%), hsl(${h3} 84% 62%))`;
}

function resolveTrackUrl(rawUrl: string): string {
  if (!rawUrl) return "";
  if (typeof window === "undefined") return rawUrl;
  try {
    const url = new URL(rawUrl, window.location.origin);
    return url.toString();
  } catch {
    return rawUrl;
  }
}

function createPlaybackUrl(track: TrackItem | null | undefined): string {
  if (!track?.audioUrl) return "";
  const resolvedUrl = resolveTrackUrl(track.audioUrl);
  if (!resolvedUrl || typeof window === "undefined") return resolvedUrl;
  try {
    const url = new URL(resolvedUrl);
    url.searchParams.set("track", track.id);
    url.searchParams.set("ts", String(track.createdAt));
    return url.toString();
  } catch {
    return `${resolvedUrl}${resolvedUrl.includes("?") ? "&" : "?"}track=${encodeURIComponent(track.id)}`;
  }
}

function pauseOtherAudioPlayers(current: HTMLAudioElement) {
  if (typeof document === "undefined") return;
  const audios = document.querySelectorAll("audio");
  audios.forEach((audio) => {
    if (audio === current) return;
    if (!audio.paused) audio.pause();
  });
}

async function forceLoadAndPlay(
  player: HTMLAudioElement,
  url: string,
  canContinue: () => boolean = () => true,
) {
  if (!canContinue()) return;
  // Force refresh media pipeline to avoid stale state after list updates/imports.
  player.pause();
  player.src = "";
  player.load();
  if (!canContinue()) return;
  player.src = url;
  player.currentTime = 0;
  player.load();
  if (!canContinue()) return;
  try {
    await player.play();
  } catch {
    if (!canContinue()) return;
    await new Promise((r) => setTimeout(r, 60));
    if (!canContinue()) return;
    await player.play().catch(() => undefined);
  }
}

export function GlobalMiniPlayer() {
  const {
    library,
    currentTrackId,
    setCurrentTrackId,
    queueIds,
    setQueueIds,
    playMode,
    setPlayMode,
  } = useMusicStore();
  const audioRef = useRef<HTMLAudioElement>(null);
  const playRequestRef = useRef(0);
  const [directTrack, setDirectTrack] = useState<TrackItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const queue = useMemo(() => {
    const base = queueIds.length ? queueIds : library.map((item) => item.id);
    return base
      .map((id) => library.find((track) => track.id === id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [library, queueIds]);

  const currentTrack = useMemo(
    () => library.find((item) => item.id === currentTrackId) ?? directTrack ?? queue[0],
    [library, currentTrackId, directTrack, queue],
  );
  const currentPlaybackUrl = useMemo(() => createPlaybackUrl(currentTrack), [currentTrack]);

  const currentIndex = useMemo(
    () => queue.findIndex((item) => item.id === currentTrack?.id),
    [queue, currentTrack?.id],
  );

  const playByIndex = async (index: number) => {
    if (!queue.length) return;
    const safeIndex = ((index % queue.length) + queue.length) % queue.length;
    const track = queue[safeIndex];
    const player = audioRef.current;
    if (!track || !player) return;
    const nextUrl = createPlaybackUrl(track);
    const requestId = ++playRequestRef.current;
    setDirectTrack(null);
    setCurrentTrackId(track.id);
    setProgress(0);
    setDuration(0);
    await forceLoadAndPlay(player, nextUrl, () => requestId === playRequestRef.current);
  };

  const playNext = async () => {
    if (!queue.length) return;
    if (playMode === "shuffle") {
      const next = Math.floor(Math.random() * queue.length);
      await playByIndex(next);
      return;
    }
    if (playMode === "single") {
      if (currentIndex < 0) {
        await playByIndex(0);
        return;
      }
      await playByIndex(currentIndex);
      return;
    }
    await playByIndex(currentIndex < 0 ? 0 : currentIndex + 1);
  };

  const playPrev = async () => {
    if (!queue.length) return;
    await playByIndex(currentIndex <= 0 ? queue.length - 1 : currentIndex - 1);
  };

  useEffect(() => {
    const player = audioRef.current;
    if (!player || !currentTrack || !currentPlaybackUrl) return;
    const nextUrl = currentPlaybackUrl;
    if (player.src !== nextUrl) {
      player.src = nextUrl;
      player.currentTime = 0;
      player.load();
    }
  }, [currentPlaybackUrl, currentTrack]);

  useEffect(() => {
    if (!directTrack && !currentTrackId && queue.length) setCurrentTrackId(queue[0].id);
  }, [currentTrackId, directTrack, queue, setCurrentTrackId]);

  useEffect(() => {
    if (queueIds.length === 0 && library.length > 0) {
      setQueueIds(library.map((item) => item.id));
    }
  }, [library, queueIds.length, setQueueIds]);

  useEffect(() => {
    const onPlayTrack = async (evt: Event) => {
      const detail = (evt as CustomEvent<{ trackId?: string }>).detail;
      const trackId = detail?.trackId;
      if (!trackId) return;
      const track = library.find((item) => item.id === trackId);
      const player = audioRef.current;
      if (!track || !player) return;
      const nextUrl = createPlaybackUrl(track);
      const requestId = ++playRequestRef.current;
      setDirectTrack(null);
      setCurrentTrackId(track.id);
      setProgress(0);
      setDuration(0);
      await forceLoadAndPlay(player, nextUrl, () => requestId === playRequestRef.current);
    };
    window.addEventListener("music:play-track", onPlayTrack as EventListener);
    return () => {
      window.removeEventListener("music:play-track", onPlayTrack as EventListener);
    };
  }, [library, setCurrentTrackId]);

  useEffect(() => {
    const onPlayDirect = async (
      evt: Event,
    ) => {
      const detail = (evt as CustomEvent<{
        track?: {
          id?: string;
          title?: string;
          audioUrl?: string;
          lyrics?: string;
          createdAt?: number;
        };
      }>).detail;
      const direct = detail?.track;
      const player = audioRef.current;
      if (!direct?.audioUrl || !player) return;
      const track: TrackItem = {
        id: direct.id || createId("direct_track"),
        title: direct.title || "未命名试听",
        audioUrl: direct.audioUrl,
        lyrics: direct.lyrics,
        createdAt: direct.createdAt ?? Date.now(),
        favorite: false,
        source: "ai",
      };
      const requestId = ++playRequestRef.current;
      setCurrentTrackId(track.id);
      setDirectTrack(track);
      setProgress(0);
      setDuration(0);
      await forceLoadAndPlay(player, createPlaybackUrl(track), () => requestId === playRequestRef.current);
    };
    window.addEventListener("music:play-direct", onPlayDirect as EventListener);
    return () => {
      window.removeEventListener("music:play-direct", onPlayDirect as EventListener);
    };
  }, [setCurrentTrackId]);

  const onTogglePlay = async () => {
    const player = audioRef.current;
    if (!player) return;
    if (player.paused) {
      await player.play().catch(() => undefined);
      return;
    }
    player.pause();
  };

  useEffect(() => {
    const onKeyDown = (evt: KeyboardEvent) => {
      if (isTypingElement(evt.target)) return;
      if (evt.code === "Space") {
        evt.preventDefault();
        void onTogglePlay();
      }
      if (evt.code === "ArrowRight") {
        evt.preventDefault();
        void playNext();
      }
      if (evt.code === "ArrowLeft") {
        evt.preventDefault();
        void playPrev();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  });

  const onSeek = (value: number) => {
    const player = audioRef.current;
    if (!player || !Number.isFinite(value)) return;
    player.currentTime = value;
    setProgress(value);
  };

  const coverStyle = { background: buildCoverGradient(currentTrack?.title || "MiniMax") };

  if (!hydrated) return null;

  return (
    <div className="mini-player fixed inset-x-3 bottom-3 z-40 rounded-2xl px-3 py-2 md:inset-x-8 md:bottom-5 md:px-4">
      <div className="flex items-center gap-3">
        <div className={`album-cover ${isPlaying ? "album-cover-spin" : ""}`} style={coverStyle} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold md:text-[0.95rem]">
              {currentTrack?.title || "未选择歌曲"}
            </p>
            <p className="theme-muted shrink-0 text-[11px]">{modeLabel(playMode)}</p>
          </div>
          <input
            type="range"
            min={0}
            max={Math.max(1, duration)}
            value={Math.min(progress, Math.max(1, duration))}
            onPointerDown={() => setIsSeeking(true)}
            onPointerUp={() => setIsSeeking(false)}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="mini-progress mt-1 w-full"
            aria-label="播放进度"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button onClick={playPrev} className="mini-btn" title="上一首">
            <Icon>
              <path d="M6 5h2v14H6zM18.5 6.2a1 1 0 0 1 0 1.6L13 12l5.5 4.2a1 1 0 0 1-1.2 1.6l-6.5-5a1 1 0 0 1 0-1.6l6.5-5a1 1 0 0 1 1.2 0z" />
            </Icon>
          </button>
          <button onClick={onTogglePlay} className="mini-btn mini-btn-primary" title="播放/暂停">
            {isPlaying ? (
              <Icon>
                <path d="M7 5h3v14H7zM14 5h3v14h-3z" />
              </Icon>
            ) : (
              <Icon>
                <path d="M8 6.8a1 1 0 0 1 1.5-.86l8 5.2a1 1 0 0 1 0 1.72l-8 5.2A1 1 0 0 1 8 17.2z" />
              </Icon>
            )}
          </button>
          <button onClick={playNext} className="mini-btn" title="下一首">
            <Icon>
              <path d="M16 5h2v14h-2zM5.5 6.2a1 1 0 0 0 0 1.6L11 12l-5.5 4.2a1 1 0 1 0 1.2 1.6l6.5-5a1 1 0 0 0 0-1.6l-6.5-5a1 1 0 0 0-1.2 0z" />
            </Icon>
          </button>
          <button
            onClick={() => setPlayMode((prev) => cycleMode(prev))}
            className="mini-btn"
            title="切换循环模式"
          >
            {playMode === "single" ? (
              <Icon>
                <path d="M6 7h9l-1.7-1.7 1.4-1.4L19 8l-4.3 4.1-1.4-1.4L15 9H6a2 2 0 0 0-2 2v1H2v-1a4 4 0 0 1 4-4zm12 10H9l1.7 1.7-1.4 1.4L5 16l4.3-4.1 1.4 1.4L9 15h9a2 2 0 0 0 2-2v-1h2v1a4 4 0 0 1-4 4zM15 11v6h-2v-1.1a2.5 2.5 0 1 1-2.5-2.5c.5 0 1 .1 1.5.4V11z" />
              </Icon>
            ) : playMode === "shuffle" ? (
              <Icon>
                <path d="M17 3h4v4h-2V5.4l-5.2 5.2-1.4-1.4L17.6 4H17zM3 7h5l3.2 3.2-1.4 1.4L7.2 9H3zm6.8 5.4 1.4 1.4L8 17H3v-2h4.2zm3.8-.6L19 17.4V16h2v4h-4v-2h1.6l-5.2-5.2z" />
              </Icon>
            ) : (
              <Icon>
                <path d="M6 7h9l-1.7-1.7 1.4-1.4L19 8l-4.3 4.1-1.4-1.4L15 9H6a2 2 0 0 0-2 2v1H2v-1a4 4 0 0 1 4-4zm12 10H9l1.7 1.7-1.4 1.4L5 16l4.3-4.1 1.4 1.4L9 15h9a2 2 0 0 0 2-2v-1h2v1a4 4 0 0 1-4 4z" />
              </Icon>
            )}
          </button>
        </div>
      </div>
      <audio
        ref={audioRef}
        className="hidden"
        preload="metadata"
        src={currentPlaybackUrl || undefined}
        onPlay={(e) => {
          pauseOtherAudioPlayers(e.currentTarget);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(e) => {
          if (!isSeeking) setProgress(e.currentTarget.currentTime || 0);
        }}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onError={() => {
          setIsPlaying(false);
        }}
        onEnded={() => {
          void playNext();
        }}
      />
    </div>
  );
}
