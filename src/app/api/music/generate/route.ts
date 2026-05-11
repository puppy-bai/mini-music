import { NextResponse } from "next/server";
import { MiniMaxClient } from "@/lib/minimax/client";
import { parseApiBody } from "@/lib/minimax/request";
import { MiniMaxRuntimeConfig } from "@/lib/minimax/types";

type Body = {
  config?: MiniMaxRuntimeConfig;
  prompt: string;
  lyrics?: string;
  isInstrumental?: boolean;
  lyricsOptimizer?: boolean;
  title?: string;
};

export async function POST(request: Request) {
  try {
    const body = await parseApiBody<Body>(request);
    const client = new MiniMaxClient(body.config);
    const result = await client.generateMusic({
      prompt: body.prompt,
      lyrics: body.lyrics,
      isInstrumental: body.isInstrumental,
      lyricsOptimizer: body.lyricsOptimizer,
      title: body.title,
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "生成失败" },
      { status: 500 },
    );
  }
}
