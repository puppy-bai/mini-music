import { NextResponse } from "next/server";
import { saveRemoteAudio } from "@/lib/server/asset-store";

type Body = {
  audioUrl: string;
  fileName?: string;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Body;
    if (!body.audioUrl?.trim()) {
      return NextResponse.json({ error: "audioUrl 不能为空" }, { status: 400 });
    }

    const result = await saveRemoteAudio(body.audioUrl, body.fileName);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "保存失败" },
      { status: 500 },
    );
  }
}
