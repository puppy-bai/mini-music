import { buildUrl, resolveConfig } from "./config";
import {
  ImageToSongInput,
  LyricsInput,
  MiniMaxRuntimeConfig,
  MusicCoverInput,
  MusicGenerateInput,
  SongResult,
} from "./types";

type JsonRecord = Record<string, unknown>;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asRecord(value: unknown): JsonRecord | undefined {
  return typeof value === "object" && value !== null
    ? (value as JsonRecord)
    : undefined;
}

function pickString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function extractTaskId(payload: unknown): string | undefined {
  const data = asRecord(payload);
  if (!data) return undefined;

  const direct =
    pickString(data.task_id) ||
    pickString(data.taskId) ||
    pickString(data.id);
  if (direct) return direct;

  const nested = asRecord(data.data);
  if (!nested) return undefined;
  return (
    pickString(nested.task_id) || pickString(nested.taskId) || pickString(nested.id)
  );
}

function findNestedByKey(payload: unknown, targetKeys: string[]): string | undefined {
  const queue: unknown[] = [payload];
  const lowered = targetKeys.map((k) => k.toLowerCase());

  while (queue.length) {
    const current = queue.shift();
    if (!current) continue;

    if (Array.isArray(current)) {
      for (const item of current) queue.push(item);
      continue;
    }

    const record = asRecord(current);
    if (!record) continue;

    for (const [key, value] of Object.entries(record)) {
      if (lowered.includes(key.toLowerCase())) {
        const str = pickString(value);
        if (str) return str;
      }
      if (typeof value === "object" && value !== null) queue.push(value);
    }
  }
  return undefined;
}

function isLikelyUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

function extractAudioUrl(payload: unknown): string | undefined {
  const data = asRecord(payload);
  if (!data) return undefined;

  const candidates: unknown[] = [
    data.audio_url,
    data.audioUrl,
    data.file_url,
    data.fileUrl,
    data.url,
  ];

  const nested = asRecord(data.data);
  if (nested) {
    candidates.push(
      nested.audio_url,
      nested.audioUrl,
      nested.file_url,
      nested.fileUrl,
      nested.url,
    );
  }

  const output = asRecord(data.output);
  if (output) {
    candidates.push(
      output.audio_url,
      output.audioUrl,
      output.file_url,
      output.fileUrl,
      output.url,
    );
  }

  for (const item of candidates) {
    const value = pickString(item);
    if (value && isLikelyUrl(value)) return value;
  }

  const nestedAudioUrl = findNestedByKey(payload, [
    "audio_url",
    "audioUrl",
    "file_url",
    "fileUrl",
    "download_url",
    "downloadUrl",
  ]);
  if (nestedAudioUrl && isLikelyUrl(nestedAudioUrl)) return nestedAudioUrl;

  const nestedAudio = pickString(asRecord(data.data)?.audio);
  if (nestedAudio && isLikelyUrl(nestedAudio)) return nestedAudio;

  return undefined;
}

function extractLyrics(payload: unknown): string | undefined {
  const data = asRecord(payload);
  if (!data) return undefined;

  const direct = pickString(data.lyrics) || pickString(data.text);
  if (direct) return direct;

  const nested = asRecord(data.data);
  if (nested) {
    const fromNested = pickString(nested.lyrics) || pickString(nested.text);
    if (fromNested) return fromNested;
  }

  const choices = Array.isArray(data.choices) ? data.choices : undefined;
  if (choices?.length) {
    const firstChoice = asRecord(choices[0]);
    const message = asRecord(firstChoice?.message);
    const content = message?.content;
    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      const textPart = content
        .map((part) => asRecord(part))
        .find((part) => pickString(part?.text));
      return textPart ? pickString(textPart.text) : undefined;
    }
  }

  return undefined;
}

function extractCoverFeatureId(payload: unknown): string | undefined {
  const data = asRecord(payload);
  if (!data) return undefined;
  return (
    pickString(data.cover_feature_id) ||
    pickString(asRecord(data.data)?.cover_feature_id)
  );
}

function uniq(items: string[]): string[] {
  return Array.from(new Set(items.filter(Boolean)));
}

function extractStatus(payload: unknown): string {
  const data = asRecord(payload);
  if (!data) return "unknown";

  const status =
    pickString(data.status) ||
    pickString(asRecord(data.data)?.status) ||
    pickString(data.state) ||
    pickString(asRecord(data.data)?.state);

  if (status) return status;

  const nested = asRecord(data.data);
  const numericStatus = nested?.status;
  if (typeof numericStatus === "number") {
    if (numericStatus === 2) return "completed";
    if (numericStatus === 1) return "processing";
  }

  const baseResp = asRecord(data.base_resp);
  const code = typeof baseResp?.status_code === "number" ? baseResp.status_code : data.status_code;
  if (code === 0) return "success";
  return "unknown";
}

async function postJson(
  url: string,
  body: JsonRecord,
  apiKey: string,
): Promise<unknown> {
  const requestInit: RequestInit = {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  };

  const candidateUrls = [
    url,
    url.includes("api.minimaxi.com")
      ? url.replace("api.minimaxi.com", "api.minimax.io")
      : undefined,
  ].filter((item): item is string => Boolean(item));

  let response: Response | undefined;
  let lastNetworkError = "";
  for (const candidate of candidateUrls) {
    try {
      response = await fetch(candidate, requestInit);
      break;
    } catch (error) {
      lastNetworkError = error instanceof Error ? error.message : String(error);
    }
  }

  if (!response) {
    throw new Error(
      `MiniMax 网络请求失败（fetch failed），请检查 Base URL 或网络连接。最后错误：${lastNetworkError}`,
    );
  }

  const payload = (await response.json().catch(() => ({}))) as unknown;
  if (!response.ok) {
    throw new Error(
      `MiniMax 请求失败: ${response.status} ${response.statusText} ${JSON.stringify(payload)}`,
    );
  }

  const payloadRecord = asRecord(payload);
  const baseResp = asRecord(payloadRecord?.base_resp);
  const statusCode =
    typeof baseResp?.status_code === "number"
      ? baseResp.status_code
      : typeof payloadRecord?.status_code === "number"
        ? payloadRecord.status_code
        : 0;
  if (statusCode !== 0) {
    const statusMsg =
      pickString(baseResp?.status_msg) ||
      pickString(payloadRecord?.status_msg) ||
      "unknown error";
    throw new Error(`MiniMax 业务错误: ${statusCode} ${statusMsg}`);
  }

  return payload;
}

async function pollTaskResult(
  queryUrl: string,
  apiKey: string,
  taskId: string,
): Promise<unknown> {
  const queryByPost = async () => {
    try {
      return await postJson(queryUrl, { task_id: taskId }, apiKey);
    } catch {
      try {
        return await postJson(queryUrl, { taskId }, apiKey);
      } catch {
        return undefined;
      }
    }
  };

  const queryByGet = async () => {
    const url = new URL(queryUrl);
    url.searchParams.set("task_id", taskId);
    const response = await fetch(url.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
    });
    if (!response.ok) return undefined;
    const payload = (await response.json().catch(() => ({}))) as unknown;
    const payloadRecord = asRecord(payload);
    const baseResp = asRecord(payloadRecord?.base_resp);
    const statusCode =
      typeof baseResp?.status_code === "number"
        ? baseResp.status_code
        : typeof payloadRecord?.status_code === "number"
          ? payloadRecord.status_code
          : 0;
    if (statusCode !== 0) return undefined;
    return payload;
  };

  const maxAttempts = 20;
  for (let i = 0; i < maxAttempts; i += 1) {
    const payload = (await queryByPost()) ?? (await queryByGet());
    if (!payload) {
      await sleep(2500);
      continue;
    }
    const status = extractStatus(payload).toLowerCase();
    const doneStatus = ["success", "succeeded", "done", "finished", "completed"];
    const runningStatus = ["running", "processing", "queued", "pending"];
    const audioUrl = extractAudioUrl(payload);

    if (audioUrl || doneStatus.some((item) => status.includes(item))) {
      return payload;
    }

    if (!runningStatus.some((item) => status.includes(item))) {
      return payload;
    }

    await sleep(2500);
  }

  throw new Error("任务轮询超时，请稍后重试。");
}

export class MiniMaxClient {
  private cfg: ReturnType<typeof resolveConfig>;

  constructor(config?: MiniMaxRuntimeConfig) {
    this.cfg = resolveConfig(config);
  }

  async generateMusic(input: MusicGenerateInput): Promise<SongResult> {
    const submitUrl = buildUrl(this.cfg.baseUrl, this.cfg.musicGenerationPath);
    const queryUrl = buildUrl(this.cfg.baseUrl, this.cfg.musicQueryPath);

    const submitPayload: JsonRecord = {
      model: this.cfg.musicModel,
      prompt: input.prompt,
      output_format: "url",
      is_instrumental: Boolean(input.isInstrumental),
      lyrics_optimizer: Boolean(input.lyricsOptimizer),
      audio_setting: {
        sample_rate: 44100,
        bitrate: 256000,
        format: "mp3",
      },
    };
    if (input.lyrics?.trim()) submitPayload.lyrics = input.lyrics.trim();

    const submitted = await postJson(submitUrl, submitPayload, this.cfg.apiKey);
    const taskId = extractTaskId(submitted);
    if (!taskId) {
      const url = extractAudioUrl(submitted);
      return {
        status: extractStatus(submitted),
        taskId: undefined,
        audioUrl: url,
        title: input.title,
        raw: submitted,
      };
    }

    try {
      const finished = await pollTaskResult(queryUrl, this.cfg.apiKey, taskId);
      return {
        status: extractStatus(finished),
        taskId,
        audioUrl: extractAudioUrl(finished),
        lyrics: extractLyrics(finished),
        title: input.title,
        raw: finished,
      };
    } catch {
      return {
        status: "processing",
        taskId,
        title: input.title,
        raw: submitted,
      };
    }
  }

  async coverMusic(input: MusicCoverInput): Promise<SongResult> {
    const preprocessPaths = uniq([
      this.cfg.musicCoverPreprocessPath,
      "/v1/music_cover_preprocess",
    ]);
    const coverPaths = uniq([this.cfg.musicCoverPath, "/v1/music_generation"]);
    const queryUrl = buildUrl(this.cfg.baseUrl, this.cfg.musicCoverQueryPath);

    let preprocessResult: unknown | undefined;
    let preprocessError = "";
    for (const path of preprocessPaths) {
      try {
        preprocessResult = await postJson(
          buildUrl(this.cfg.baseUrl, path),
          {
            model: this.cfg.coverModel,
            audio_url: input.sourceAudioUrl,
          },
          this.cfg.apiKey,
        );
        break;
      } catch (error) {
        preprocessError = error instanceof Error ? error.message : String(error);
      }
    }

    const coverFeatureId = preprocessResult
      ? extractCoverFeatureId(preprocessResult)
      : undefined;
    const preprocessedLyrics = preprocessResult
      ? pickString(asRecord(preprocessResult)?.formatted_lyrics)
      : undefined;

    let submitted: unknown | undefined;
    let submitError = "";
    for (const path of coverPaths) {
      const payload: JsonRecord = {
        model: this.cfg.coverModel,
        prompt: input.stylePrompt,
        output_format: "url",
        audio_setting: {
          sample_rate: 44100,
          bitrate: 256000,
          format: "mp3",
        },
      };

      if (coverFeatureId) {
        payload.cover_feature_id = coverFeatureId;
        if (preprocessedLyrics) payload.lyrics = preprocessedLyrics;
      } else {
        payload.audio_url = input.sourceAudioUrl;
      }

      try {
        submitted = await postJson(
          buildUrl(this.cfg.baseUrl, path),
          payload,
          this.cfg.apiKey,
        );
        break;
      } catch (error) {
        submitError = error instanceof Error ? error.message : String(error);
      }
    }

    if (!submitted) {
      throw new Error(
        `翻唱失败：预处理错误: ${preprocessError || "none"}；生成错误: ${submitError || "none"}`,
      );
    }

    const taskId = extractTaskId(submitted);
    if (!taskId) {
      return {
        status: extractStatus(submitted),
        audioUrl: extractAudioUrl(submitted),
        title: input.title,
        raw: {
          preprocess: preprocessResult,
          generation: submitted,
        },
      };
    }
    try {
      const finished = await pollTaskResult(queryUrl, this.cfg.apiKey, taskId);
      return {
        status: extractStatus(finished),
        taskId,
        audioUrl: extractAudioUrl(finished),
        title: input.title,
        raw: {
          preprocess: preprocessResult,
          generation: finished,
        },
      };
    } catch {
      return {
        status: "processing",
        taskId,
        title: input.title,
        raw: {
          preprocess: preprocessResult,
          generation: submitted,
        },
      };
    }
  }

  async generateLyrics(input: LyricsInput): Promise<SongResult> {
    const url = buildUrl(this.cfg.baseUrl, this.cfg.lyricsGenerationPath);

    const prompt = input.prompt.trim();
    if (!prompt) {
      throw new Error("歌词提示词不能为空。");
    }

    // Lyrics endpoint parameter contracts vary by account/doc version.
    // Try strict-to-minimal payloads and stop at the first success.
    const payloadCandidates: JsonRecord[] = [
      {
        model: this.cfg.lyricsModel,
        prompt,
        title: input.title ?? "",
        language: input.language ?? "zh",
      },
      {
        model: this.cfg.lyricsModel,
        prompt,
      },
      {
        model: this.cfg.lyricsModel,
        theme: prompt,
        language: input.language ?? "zh",
      },
      {
        model: this.cfg.lyricsModel,
        mode: "write_full_song",
        prompt,
      },
      {
        model: this.cfg.lyricsModel,
        mode: "write_full_song",
        theme: prompt,
      },
      {
        mode: "write_full_song",
        prompt,
      },
      {
        mode: "write_full_song",
        theme: prompt,
      },
      {
        prompt,
      },
      {
        theme: prompt,
      },
    ];

    let result: unknown | undefined;
    let lastError = "";
    for (const payload of payloadCandidates) {
      try {
        result = await postJson(url, payload, this.cfg.apiKey);
        break;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
      }
    }

    if (!result) {
      throw new Error(
        `歌词接口参数校验失败，请检查歌词接口路径或模型名。最后一次错误：${lastError}`,
      );
    }

    return {
      status: extractStatus(result),
      lyrics: extractLyrics(result),
      raw: result,
    };
  }

  async imageToSong(input: ImageToSongInput): Promise<SongResult> {
    const imageUrl = buildUrl(this.cfg.baseUrl, this.cfg.imageUnderstandingPath);
    const imagePayload: JsonRecord = {
      model: this.cfg.vlmModel,
      prompt:
        "请描述图片中的核心主题、情绪、场景、速度、适合的乐器和演唱风格，输出为可用于音乐生成的简短提示词。",
      image: input.imageDataUrl,
    };
    const imageResult = await postJson(imageUrl, imagePayload, this.cfg.apiKey);
    const visualPrompt = extractLyrics(imageResult);

    const prompt = [input.userStylePrompt, visualPrompt]
      .filter(Boolean)
      .join("；")
      .trim();

    return this.generateMusic({
      prompt,
      lyricsOptimizer: true,
      isInstrumental: false,
    });
  }
}
