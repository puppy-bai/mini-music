import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";

const ALLOWED = [
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/flac",
  "audio/ogg",
  "audio/aac",
  "audio/x-m4a",
  "audio/mp4",
];

function sanitizeName(name: string) {
  return name.replace(/[^\w\-\.]/g, "_");
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "缺少文件" }, { status: 400 });
    }
    if (!ALLOWED.includes(file.type)) {
      return NextResponse.json({ error: `不支持的音频格式: ${file.type || "unknown"}` }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = path.extname(file.name) || ".mp3";
    const fileName = `${Date.now()}_${sanitizeName(path.basename(file.name, ext))}_${randomUUID().slice(0, 8)}${ext}`;
    let publicUrl = `/library/${fileName}`;
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const blob = await put(`library/${fileName}`, bytes, {
        access: "public",
        addRandomSuffix: false,
        contentType: file.type || "audio/mpeg",
      });
      publicUrl = blob.url;
    } else {
      const dir = path.join(process.cwd(), "public", "library");
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, fileName), bytes);
    }

    return NextResponse.json({
      title: path.basename(file.name, ext),
      publicUrl,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "导入失败" },
      { status: 500 },
    );
  }
}
