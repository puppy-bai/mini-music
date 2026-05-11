import { MiniMaxRuntimeConfig } from "./types";

type RequestBody = {
  config?: MiniMaxRuntimeConfig;
} & Record<string, unknown>;

export async function parseApiBody<T extends RequestBody>(
  request: Request,
): Promise<T> {
  return (await request.json()) as T;
}
