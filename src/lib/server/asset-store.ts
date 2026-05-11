import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";

function sanitizeName(name: string) {
  return name.replace(/[^a-zA-Z0-9\-_]/g, "_").slice(0, 40);
}

function inferExtFromContentType(contentType: string | null) {
  if (!contentType) return "mp3";
  if (contentType.includes("wav")) return "wav";
  if (contentType.includes("mpeg") || contentType.includes("mp3")) return "mp3";
  return "mp3";
}

export async function saveRemoteAudio(remoteUrl: string, rawName?: string) {
  const response = await fetch(remoteUrl);
  if (!response.ok) {
    throw new Error(`下载音频失败: ${response.status} ${response.statusText}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const ext = inferExtFromContentType(response.headers.get("content-type"));
  const baseName = sanitizeName(rawName?.trim() || "song");
  const finalName = `${Date.now()}_${baseName}.${ext}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`generated/${finalName}`, buffer, {
      access: "public",
      addRandomSuffix: false,
      contentType: response.headers.get("content-type") || "audio/mpeg",
    });
    return {
      fileName: finalName,
      publicUrl: blob.url,
    };
  }

  const outputDir = path.join(process.cwd(), "public", "generated");
  await mkdir(outputDir, { recursive: true });
  const target = path.join(outputDir, finalName);
  await writeFile(target, buffer);

  return {
    fileName: finalName,
    publicUrl: `/generated/${finalName}`,
  };
}
