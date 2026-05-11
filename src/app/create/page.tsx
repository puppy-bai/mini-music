"use client";

import { useMemo, useState } from "react";
import { TopNav } from "@/components/top-nav";
import { createId, requestPlayDirect, TrackItem, useMusicStore } from "@/lib/client/music-store";

type SongResult = {
  status?: string;
  audioUrl?: string;
  lyrics?: string;
  taskId?: string;
  raw?: unknown;
};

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

export default function CreatePage() {
  const { config, setConfig, library, setLibrary, playlists, setPlaylists, currentTrackId } =
    useMusicStore();
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("空闲");
  const [musicTitle, setMusicTitle] = useState("Aurora Light");
  const [musicPrompt, setMusicPrompt] = useState("Future pop, warm synth, uplifting, 110 BPM");
  const [musicLyrics, setMusicLyrics] = useState("");
  const [lyricsOptimizer, setLyricsOptimizer] = useState(true);
  const [isInstrumental, setIsInstrumental] = useState(false);
  const [lyricsPrompt, setLyricsPrompt] = useState("写一段适合未来感流行曲风的副歌歌词");
  const [lyricsLanguage, setLyricsLanguage] = useState("zh");
  const [generatedLyrics, setGeneratedLyrics] = useState("");
  const [previewTrack, setPreviewTrack] = useState<TrackItem | null>(null);
  const [targetPlaylistId, setTargetPlaylistId] = useState("");

  const canCall = useMemo(() => Boolean(config.apiKey?.trim()), [config.apiKey]);

  const updateConfig = (patch: Partial<typeof config>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const callApi = async (path: string, payload: Record<string, unknown>) => {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, config }),
    });
    const data = (await response.json()) as SongResult & { error?: string };
    if (!response.ok) throw new Error(data.error || "调用失败");
    return data;
  };

  const onGenerateMusic = async () => {
    if (!canCall) return setStatus("请先填写 API Key");
    setLoading(true);
    setStatus("正在创作歌曲...");
    try {
      const data = await callApi("/api/music/generate", {
        prompt: musicPrompt,
        lyrics: musicLyrics,
        isInstrumental,
        lyricsOptimizer,
        title: musicTitle,
      });
      if (!data.audioUrl) return setStatus("调用成功，但没有拿到音频 URL");
      setPreviewTrack({
        id: createId("preview"),
        title: musicTitle.trim() || "未命名试听",
        audioUrl: data.audioUrl,
        lyrics: data.lyrics || generatedLyrics,
        createdAt: Date.now(),
        favorite: false,
        source: "ai",
      });
      setStatus("试听已生成，你可以选择保存到歌单。");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "生成失败");
    } finally {
      setLoading(false);
    }
  };

  const onGenerateLyrics = async () => {
    if (!canCall) return setStatus("请先填写 API Key");
    setLoading(true);
    setStatus("正在生成歌词...");
    try {
      const data = await callApi("/api/lyrics/generate", {
        prompt: lyricsPrompt,
        language: lyricsLanguage,
      });
      const value = data.lyrics || "";
      setGeneratedLyrics(value);
      if (value) setMusicLyrics(value);
      setStatus(value ? "歌词生成成功，已填充到歌曲创作区。" : "没有生成到歌词");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "歌词生成失败");
    } finally {
      setLoading(false);
    }
  };

  const savePreviewToLibrary = () => {
    if (!previewTrack) return setStatus("暂无可保存试听");
    void (async () => {
      setLoading(true);
      setStatus("正在保存到本地音乐库...");
      let finalAudioUrl = previewTrack.audioUrl;
      try {
        const response = await fetch("/api/assets/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioUrl: previewTrack.audioUrl,
            fileName: previewTrack.title,
          }),
        });
        const payload = (await response.json()) as {
          publicUrl?: string;
          error?: string;
        };
        if (!response.ok || !payload.publicUrl) {
          throw new Error(payload.error || "本地保存失败");
        }
        finalAudioUrl = payload.publicUrl;
      } catch (error) {
        setStatus(
          `本地保存失败，已退回远程链接保存：${
            error instanceof Error ? error.message : "unknown"
          }`,
        );
      }

      const track: TrackItem = {
        ...previewTrack,
        id: createId("track"),
        audioUrl: finalAudioUrl,
        createdAt: Date.now(),
      };
      setLibrary((prev) => [track, ...prev].slice(0, 300));
      if (targetPlaylistId) {
        setPlaylists((prev) =>
          prev.map((item) =>
            item.id === targetPlaylistId
              ? {
                  ...item,
                  trackIds: item.trackIds.includes(track.id)
                    ? item.trackIds
                    : [track.id, ...item.trackIds],
                }
              : item,
          ),
        );
      }
      setStatus("已保存到音乐库。可前往音乐播放器页面播放。");
      setLoading(false);
    })();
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

  return (
    <main className="page-fade-in theme-text mx-auto min-h-screen w-full max-w-[1450px] p-5 md:p-8">
      <TopNav />
      <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
        <section className="space-y-6">
          <div className="glass-card rounded-3xl p-6">
            <h2 className="panel-title">AI 创作台</h2>
            <p className="panel-subtitle">先创作试听，再决定是否保存到歌单</p>
            <div className="grid gap-3 md:grid-cols-2">
              <input
                type="password"
                value={config.apiKey}
                onChange={(e) => updateConfig({ apiKey: e.target.value })}
                placeholder="API Key"
                className="input-neo rounded-xl px-3 py-2 outline-none"
              />
              <input
                value={config.baseUrl}
                onChange={(e) => updateConfig({ baseUrl: e.target.value })}
                placeholder="Base URL"
                className="input-neo rounded-xl px-3 py-2 outline-none"
              />
              <input
                value={config.musicModel}
                onChange={(e) => updateConfig({ musicModel: e.target.value })}
                placeholder="music model"
                className="input-neo rounded-xl px-3 py-2 outline-none"
              />
              <input
                value={config.musicGenerationPath}
                onChange={(e) => updateConfig({ musicGenerationPath: e.target.value })}
                placeholder="music path"
                className="input-neo rounded-xl px-3 py-2 outline-none"
              />
            </div>
          </div>

          <div className="glass-card rounded-3xl p-6">
            <h3 className="panel-title">歌曲创作</h3>
            <p className="panel-subtitle">输入风格和歌词，生成可即时试听的完整音频</p>
            <div className="grid gap-3">
              <input
                value={musicTitle}
                onChange={(e) => setMusicTitle(e.target.value)}
                placeholder="歌曲名"
                className="input-neo rounded-xl px-3 py-2 outline-none"
              />
              <textarea
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                placeholder="风格描述"
                className="input-neo min-h-24 rounded-xl px-3 py-2 outline-none"
              />
              <textarea
                value={musicLyrics}
                onChange={(e) => setMusicLyrics(e.target.value)}
                placeholder="歌词（可选）"
                className="input-neo min-h-28 rounded-xl px-3 py-2 outline-none"
              />
              <div className="flex flex-wrap gap-5 text-sm text-zinc-600">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={lyricsOptimizer}
                    onChange={(e) => setLyricsOptimizer(e.target.checked)}
                  />
                  自动生成歌词
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isInstrumental}
                    onChange={(e) => setIsInstrumental(e.target.checked)}
                  />
                  纯音乐
                </label>
              </div>
              <button
                onClick={onGenerateMusic}
                disabled={loading}
                className="btn-premium btn-smooth rounded-xl px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-40"
              >
                生成试听
              </button>
            </div>
          </div>

          <div className="glass-card rounded-3xl p-6">
            <h3 className="panel-title">歌词助手</h3>
            <p className="panel-subtitle">先生成歌词，再一键填入歌曲创作区</p>
            <div className="grid gap-3">
              <textarea
                value={lyricsPrompt}
                onChange={(e) => setLyricsPrompt(e.target.value)}
                placeholder="歌词主题"
                className="input-neo min-h-20 rounded-xl px-3 py-2 outline-none"
              />
              <input
                value={lyricsLanguage}
                onChange={(e) => setLyricsLanguage(e.target.value)}
                placeholder="语言，如 zh / en"
                className="input-neo rounded-xl px-3 py-2 outline-none"
              />
              <button
                onClick={onGenerateLyrics}
                disabled={loading}
                className="btn-smooth rounded-xl border border-white/20 px-4 py-2.5 text-sm hover:border-cyan-300 disabled:opacity-40"
              >
                生成歌词并填入歌曲
              </button>
            </div>
          </div>
        </section>

        <section className="space-y-6">
          <div className="glass-card rounded-3xl p-6">
            <h3 className="panel-title">试听卡片</h3>
            <p className="panel-subtitle">状态：{status}</p>
            {!previewTrack && <p className="text-sm text-zinc-500">还没有试听结果。</p>}
            {previewTrack && (
              <div className="space-y-3">
                <button
                  onClick={() =>
                    requestPlayDirect({
                      id: previewTrack.id,
                      title: previewTrack.title,
                      audioUrl: previewTrack.audioUrl,
                      lyrics: previewTrack.lyrics,
                      createdAt: previewTrack.createdAt,
                    })
                  }
                  className="glass-soft btn-smooth w-full rounded-2xl p-4 text-left"
                >
                  <p className="text-base font-medium">{previewTrack.title}</p>
                  <p className="text-xs text-zinc-500">
                    {new Date(previewTrack.createdAt).toLocaleString()}
                  </p>
                  <p className="mt-3 text-xs text-zinc-500">
                    点击卡片后将由底部播放器开始播放
                  </p>
                  {currentTrackId === previewTrack.id && (
                    <p className="mt-1 text-xs font-medium text-cyan-500">播放中</p>
                  )}
                </button>
                <select
                  value={targetPlaylistId}
                  onChange={(e) => setTargetPlaylistId(e.target.value)}
                  className="input-neo w-full rounded-xl px-3 py-2 text-sm outline-none"
                >
                  <option value="">仅保存到音乐库（不加入歌单）</option>
                  {playlists.map((item) => (
                    <option key={item.id} value={item.id}>
                      加入歌单：{item.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={savePreviewToLibrary}
                  disabled={loading}
                  className="btn-premium btn-smooth w-full rounded-xl px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-50"
                >
                  保存到音乐库
                </button>
                <button
                  onClick={() => saveAsLocal(previewTrack.audioUrl, previewTrack.title)}
                  className="btn-smooth w-full rounded-xl border border-white/20 px-4 py-2.5 text-sm hover:border-cyan-300"
                >
                  另存为到本地
                </button>
              </div>
            )}
          </div>

          <div className="glass-card rounded-3xl p-6">
            <h3 className="panel-title">歌词预览</h3>
            <pre className="max-h-[340px] overflow-auto rounded-2xl border border-white/20 bg-slate-900/20 p-3 text-xs text-zinc-700">
              {generatedLyrics || "暂未生成歌词"}
            </pre>
          </div>

          <div className="glass-card rounded-3xl p-6 text-sm text-zinc-600">
            已有音乐库：{library.length} 首，歌单：{playlists.length} 个。前往“音乐播放器”可完整管理。
          </div>
        </section>
      </div>
    </main>
  );
}
