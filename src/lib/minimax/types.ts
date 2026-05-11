export type MiniMaxRuntimeConfig = {
  apiKey?: string;
  baseUrl?: string;
  musicModel?: string;
  coverModel?: string;
  lyricsModel?: string;
  vlmModel?: string;
  musicGenerationPath?: string;
  musicQueryPath?: string;
  musicCoverPath?: string;
  musicCoverQueryPath?: string;
  musicCoverPreprocessPath?: string;
  lyricsGenerationPath?: string;
  imageUnderstandingPath?: string;
};

export type MusicGenerateInput = {
  prompt: string;
  lyrics?: string;
  isInstrumental?: boolean;
  lyricsOptimizer?: boolean;
  outputFormat?: "mp3" | "wav";
  title?: string;
};

export type MusicCoverInput = {
  sourceAudioUrl: string;
  stylePrompt: string;
  outputFormat?: "mp3" | "wav";
  title?: string;
};

export type LyricsInput = {
  prompt: string;
  title?: string;
  language?: string;
};

export type ImageToSongInput = {
  imageDataUrl: string;
  userStylePrompt: string;
};

export type SongResult = {
  taskId?: string;
  status: string;
  audioUrl?: string;
  lyrics?: string;
  title?: string;
  raw?: unknown;
};
