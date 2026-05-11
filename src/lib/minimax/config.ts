import { MiniMaxRuntimeConfig } from "./types";

const DEFAULT_BASE_URL = "https://api.minimaxi.com";

export function resolveConfig(config?: MiniMaxRuntimeConfig) {
  const merged = {
    apiKey: config?.apiKey?.trim() || process.env.MINIMAX_API_KEY?.trim() || "",
    baseUrl:
      config?.baseUrl?.trim() ||
      process.env.MINIMAX_BASE_URL?.trim() ||
      DEFAULT_BASE_URL,
    musicModel: config?.musicModel?.trim() || "music-2.6",
    coverModel: config?.coverModel?.trim() || "music-cover",
    lyricsModel: config?.lyricsModel?.trim() || "lyrics_generation",
    vlmModel: config?.vlmModel?.trim() || "coding-plan-vlm",
    musicGenerationPath:
      config?.musicGenerationPath?.trim() || "/v1/music_generation",
    musicQueryPath: config?.musicQueryPath?.trim() || "/v1/query/music_generation",
    musicCoverPath: config?.musicCoverPath?.trim() || "/v1/music_generation",
    musicCoverQueryPath:
      config?.musicCoverQueryPath?.trim() || "/v1/query/music_generation",
    musicCoverPreprocessPath:
      config?.musicCoverPreprocessPath?.trim() || "/v1/music_cover_preprocess",
    lyricsGenerationPath:
      config?.lyricsGenerationPath?.trim() || "/v1/lyrics_generation",
    imageUnderstandingPath:
      config?.imageUnderstandingPath?.trim() || "/v1/image_understanding",
  };

  if (!merged.apiKey) {
    throw new Error("缺少 MiniMax API Key，请在设置面板填写或配置 MINIMAX_API_KEY。");
  }

  return merged;
}

export function buildUrl(baseUrl: string, path: string) {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}
