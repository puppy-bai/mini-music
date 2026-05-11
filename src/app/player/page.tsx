"use client";

import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { TopNav } from "@/components/top-nav";
import { createId, requestPlayTrack, useMusicStore } from "@/lib/client/music-store";

const MAX_RENDER_TRACKS = 120;
const MAX_QUEUE_TRACKS = 500;

function detectExtFromUrl(url: string): string {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    if (pathname.endsWith(".wav")) return "wav";
    if (pathname.endsWith(".flac")) return "flac";
    if (pathname.endsWith(".aac")) return "aac";
    return "mp3";
  } catch {
    return "mp3";
  }
}

export default function PlayerPage() {
  const {
    library,
    setLibrary,
    playlists,
    setPlaylists,
    currentTrackId,
    setCurrentTrackId,
    activePlaylistId,
    setActivePlaylistId,
    setQueueIds,
  } = useMusicStore();
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [status, setStatus] = useState("");
  const [openTrackMenuId, setOpenTrackMenuId] = useState("");
  const [openPlaylistMenuId, setOpenPlaylistMenuId] = useState("");
  const libraryById = useMemo(() => new Map(library.map((track) => [track.id, track])), [library]);

  const currentTrack = useMemo(
    () => library.find((item) => item.id === currentTrackId),
    [library, currentTrackId],
  );
  const activePlaylist = playlists.find((item) => item.id === activePlaylistId);
  const visibleTracks = useMemo(
    () =>
      activePlaylist
        ? activePlaylist.trackIds
            .map((id) => libraryById.get(id))
            .filter((item): item is NonNullable<typeof item> => Boolean(item))
        : library,
    [activePlaylist, library, libraryById],
  );
  const renderTracks = useMemo(
    () => visibleTracks.slice(0, MAX_RENDER_TRACKS),
    [visibleTracks],
  );

  const playTrack = (trackId: string) => {
    setCurrentTrackId(trackId);
    requestPlayTrack(trackId);
  };

  const toggleFavorite = (trackId: string) => {
    setLibrary((prev) =>
      prev.map((item) =>
        item.id === trackId ? { ...item, favorite: !item.favorite } : item,
      ),
    );
  };

  const removeTrack = (trackId: string) => {
    setLibrary((prev) => prev.filter((item) => item.id !== trackId));
    setPlaylists((prev) =>
      prev.map((item) => ({
        ...item,
        trackIds: item.trackIds.filter((id) => id !== trackId),
      })),
    );
    if (currentTrackId === trackId) {
      setCurrentTrackId("");
    }
  };

  const createPlaylist = () => {
    const name = newPlaylistName.trim();
    if (!name) {
      setStatus("请先输入歌单名称。");
      return;
    }
    if (playlists.some((item) => item.name === name)) {
      setStatus("歌单名称已存在，请换一个。");
      return;
    }
    const playlist = {
      id: createId("playlist"),
      name,
      createdAt: Date.now(),
      trackIds: [],
    };
    setPlaylists((prev) => [playlist, ...prev]);
    setActivePlaylistId(playlist.id);
    setNewPlaylistName("");
    setStatus(`已创建歌单：${name}`);
  };

  const addToPlaylist = (playlistId: string, trackId: string) => {
    if (!playlistId) return;
    setPlaylists((prev) =>
      prev.map((item) =>
        item.id === playlistId
          ? {
              ...item,
              trackIds: item.trackIds.includes(trackId)
                ? item.trackIds
                : [...item.trackIds, trackId],
            }
          : item,
      ),
    );
  };

  const renameTrack = (trackId: string) => {
    const track = library.find((item) => item.id === trackId);
    if (!track) return;
    const nextName = window.prompt("重命名歌曲", track.title)?.trim();
    if (!nextName) return;
    setLibrary((prev) =>
      prev.map((item) => (item.id === trackId ? { ...item, title: nextName } : item)),
    );
    setStatus(`已重命名歌曲：${nextName}`);
  };

  const renamePlaylist = (playlistId: string) => {
    const playlist = playlists.find((item) => item.id === playlistId);
    if (!playlist) return;
    const nextName = window.prompt("重命名歌单", playlist.name)?.trim();
    if (!nextName) return;
    if (playlists.some((item) => item.id !== playlistId && item.name === nextName)) {
      setStatus("歌单名称已存在，请换一个。");
      return;
    }
    setPlaylists((prev) =>
      prev.map((item) => (item.id === playlistId ? { ...item, name: nextName } : item)),
    );
    setStatus(`已重命名歌单：${nextName}`);
  };

  const deletePlaylist = (playlistId: string) => {
    const playlist = playlists.find((item) => item.id === playlistId);
    if (!playlist) return;
    const confirmed = window.confirm(`确认删除歌单「${playlist.name}」吗？`);
    if (!confirmed) return;
    setPlaylists((prev) => prev.filter((item) => item.id !== playlistId));
    if (activePlaylistId === playlistId) setActivePlaylistId("");
    setStatus(`已删除歌单：${playlist.name}`);
  };

  const importLocalAudio = async (event: ChangeEvent<HTMLInputElement>) => {
    const fileList = event.target.files;
    if (!fileList?.length) return;
    setStatus("正在导入本地音频...");
    const files = Array.from(fileList);
    const importedTracks: Array<{
      id: string;
      title: string;
      audioUrl: string;
      source: "local";
      favorite: boolean;
      createdAt: number;
    }> = [];
    for (const file of files) {
      const formData = new FormData();
      formData.append("file", file);
      try {
        const response = await fetch("/api/library/import", {
          method: "POST",
          body: formData,
        });
        const payload = (await response.json()) as {
          error?: string;
          title?: string;
          publicUrl?: string;
        };
        const publicUrl = payload.publicUrl;
        if (!response.ok || !publicUrl) throw new Error(payload.error || "导入失败");
        importedTracks.push({
          id: createId("track_local"),
          title: payload.title || file.name,
          audioUrl: publicUrl,
          source: "local",
          favorite: false,
          createdAt: Date.now(),
        });
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "导入失败");
      }
    }
    if (importedTracks.length > 0) {
      setLibrary((prev) => {
        const seenIds = new Set(prev.map((item) => item.id));
        const nextTracks = importedTracks.reverse().filter((item) => !seenIds.has(item.id));
        return [...nextTracks, ...prev];
      });
      setStatus(`本地音频导入完成，共 ${importedTracks.length} 首`);
    }
    event.target.value = "";
  };

  const saveAsLocal = (audioUrl: string, title: string) => {
    const ext = detectExtFromUrl(audioUrl);
    const safeTitle = (title || "未命名音乐").replace(/[\\/:*?"<>|]/g, "_");
    const a = document.createElement("a");
    a.href = audioUrl;
    a.download = `${safeTitle}.${ext}`;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setStatus("已触发另存为，请在浏览器下载提示中保存文件。");
  };

  useEffect(() => {
    const ids = visibleTracks.slice(0, MAX_QUEUE_TRACKS).map((item) => item.id);
    setQueueIds((prev) => {
      if (prev.length === ids.length && prev.every((id, index) => id === ids[index])) return prev;
      return ids;
    });
  }, [setQueueIds, visibleTracks]);

  useEffect(() => {
    const onPointerDown = (evt: PointerEvent) => {
      const target = evt.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("[data-menu-root='1']")) return;
      setOpenTrackMenuId("");
      setOpenPlaylistMenuId("");
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return (
    <main className="page-fade-in theme-text mx-auto min-h-screen w-full max-w-[1450px] p-5 md:p-8">
      <TopNav />
      <div className="grid gap-6 xl:grid-cols-[320px_1fr]">
        <aside className="glass-card rounded-3xl p-5">
          <h2 className="panel-title">歌单管理</h2>
          <p className="panel-subtitle">创建、切换和整理你的播放列表</p>
          <div className="mt-3 flex items-center gap-2">
            <input
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="新建歌单"
              className="input-neo flex-1 rounded-xl px-3 py-2 text-sm outline-none"
            />
            <button
              onClick={createPlaylist}
              disabled={!newPlaylistName.trim()}
              className="btn-premium btn-smooth rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              创建
            </button>
          </div>
          <div className="h-scroll-clean mt-4 flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setActivePlaylistId("")}
              className={`playlist-chip ${
                activePlaylistId ? "" : "playlist-chip-active"
              }`}
            >
              全部音乐 ({library.length})
            </button>
            {playlists.map((item) => (
              <div key={item.id} className="relative flex items-center gap-1" data-menu-root="1">
                <button
                  onClick={() => setActivePlaylistId(item.id)}
                  className={`playlist-chip ${
                    activePlaylistId === item.id ? "playlist-chip-active" : ""
                  }`}
                  title={item.name}
                >
                  {item.name} ({item.trackIds.length})
                </button>
                <button
                  onClick={() =>
                    setOpenPlaylistMenuId((prev) => (prev === item.id ? "" : item.id))
                  }
                  className="menu-dot-btn"
                  title="歌单更多操作"
                >
                  ⋯
                </button>
                {openPlaylistMenuId === item.id && (
                  <div className="context-menu context-menu-top-right">
                    <button
                      className="context-menu-item"
                      onClick={() => {
                        renamePlaylist(item.id);
                        setOpenPlaylistMenuId("");
                      }}
                    >
                      重命名歌单
                    </button>
                    <button
                      className="context-menu-item text-rose-300"
                      onClick={() => {
                        deletePlaylist(item.id);
                        setOpenPlaylistMenuId("");
                      }}
                    >
                      删除歌单
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          <label className="btn-smooth mt-5 block rounded-xl border border-dashed border-white/30 bg-white/10 px-3 py-3 text-center text-sm hover:border-cyan-300">
            导入本地音频
            <input
              type="file"
              accept="audio/*"
              multiple
              onChange={importLocalAudio}
              className="hidden"
            />
          </label>
          {status && <p className="theme-muted mt-3 text-xs">{status}</p>}
        </aside>

        <section className="space-y-5">
          <div className="glass-card rounded-3xl p-5">
            <div className="flex items-center gap-4">
              <div
                className="album-cover"
                style={{
                  background:
                    "linear-gradient(135deg, hsl(195 90% 70%), hsl(245 82% 67%), hsl(320 78% 68%))",
                }}
              >
                <span className="album-cover-title">{currentTrack?.title?.slice(0, 2) || "♪"}</span>
              </div>
              <div>
                <p className="panel-title">{currentTrack?.title || "未选择歌曲"}</p>
                <p className="panel-subtitle">播放控制在底部迷你播放器</p>
              </div>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-5">
            <h3 className="panel-title">专辑网格</h3>
            <p className="panel-subtitle">点击封面即可播放，支持 AI 创作和本地导入</p>
            {visibleTracks.length > renderTracks.length && (
              <p className="theme-muted mt-1 text-xs">
                当前数据量较大，为保证流畅仅渲染前 {renderTracks.length} 首（共 {visibleTracks.length} 首）
              </p>
            )}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {renderTracks.map((track) => (
                <div
                  key={`cover_${track.id}`}
                  className="album-grid-card group relative rounded-2xl p-3"
                  data-menu-root="1"
                >
                  <button
                    onClick={() => playTrack(track.id)}
                    className="w-full text-left"
                  >
                  <div
                    className="album-cover album-cover-grid"
                    style={{
                      background: `linear-gradient(135deg, hsl(${(track.title.length * 37) % 360} 85% 72%), hsl(${((track.title.length * 37) % 360) + 70} 82% 64%), hsl(${((track.title.length * 37) % 360) + 130} 80% 62%))`,
                    }}
                  >
                    <span className="album-cover-title">{track.title.slice(0, 2)}</span>
                  </div>
                  <p className="mt-3 truncate text-[0.95rem] font-semibold">{track.title}</p>
                  <p className="theme-muted text-[0.78rem]">{track.source === "local" ? "本地导入" : "AI 创作"}</p>
                  </button>
                  <button
                    onClick={() => setOpenTrackMenuId((prev) => (prev === track.id ? "" : track.id))}
                    className="menu-dot-btn absolute bottom-2 right-2"
                    title="歌曲更多操作"
                  >
                    ⋯
                  </button>
                  {openTrackMenuId === track.id && (
                    <div className="context-menu context-menu-bottom-right">
                      <button
                        className="context-menu-item"
                        onClick={() => {
                          renameTrack(track.id);
                          setOpenTrackMenuId("");
                        }}
                      >
                        重命名歌曲
                      </button>
                      <button
                        className="context-menu-item"
                        onClick={() => {
                          saveAsLocal(track.audioUrl, track.title);
                          setOpenTrackMenuId("");
                        }}
                      >
                        下载
                      </button>
                      {playlists.map((item) => (
                        <button
                          key={`${track.id}_${item.id}`}
                          className="context-menu-item"
                          onClick={() => {
                            addToPlaylist(item.id, track.id);
                            setStatus(`已添加到歌单：${item.name}`);
                            setOpenTrackMenuId("");
                          }}
                        >
                          加到歌单：{item.name}
                        </button>
                      ))}
                      <button
                        className="context-menu-item text-rose-300"
                        onClick={() => {
                          removeTrack(track.id);
                          setOpenTrackMenuId("");
                        }}
                      >
                        删除歌曲
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card rounded-3xl p-4">
            <h3 className="panel-title">
              {activePlaylist ? `歌单：${activePlaylist.name}` : "全部音乐"}
            </h3>
            <p className="panel-subtitle">快速播放、收藏、删除或加入歌单</p>
            <div className="space-y-2">
              {visibleTracks.length === 0 && (
                <p className="text-sm text-zinc-500">暂无音乐，可在 AI 创作页生成，或导入本地音频。</p>
              )}
              {renderTracks.map((track) => (
                <div key={track.id} className="glass-soft flex flex-wrap items-center gap-2 rounded-2xl p-3">
                  <button
                    onClick={() => playTrack(track.id)}
                    className="btn-smooth rounded-lg border border-white/20 px-3 py-1 text-sm hover:border-cyan-300"
                  >
                    {currentTrackId === track.id ? "播放中" : "播放"}
                  </button>
                  <button
                    onClick={() => toggleFavorite(track.id)}
                    className="btn-smooth rounded-lg border border-white/20 px-3 py-1 text-sm hover:border-cyan-300"
                  >
                    {track.favorite ? "已收藏" : "收藏"}
                  </button>
                  <button
                    onClick={() => removeTrack(track.id)}
                    className="btn-smooth rounded-lg border border-red-300/40 px-3 py-1 text-sm text-red-200 hover:border-red-300"
                  >
                    删除
                  </button>
                  <button
                    onClick={() => saveAsLocal(track.audioUrl, track.title)}
                    className="btn-smooth rounded-lg border border-white/20 px-3 py-1 text-sm hover:border-cyan-300"
                  >
                    另存为
                  </button>
                  <select
                    defaultValue=""
                    onChange={(e) => addToPlaylist(e.target.value, track.id)}
                    className="input-neo rounded-lg border border-white/20 px-2 py-1 text-sm"
                  >
                    <option value="">加入歌单</option>
                    {playlists.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{track.title}</p>
                    <p className="text-xs text-zinc-500">
                      {track.source === "local" ? "本地导入" : "AI 创作"} ·{" "}
                      {new Date(track.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
