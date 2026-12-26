import {
  EXTRACT_ERROR_MESSAGES,
  ExtractError,
  extractFromUrl,
} from "@/lib/extract/fetch-article";

export const maxDuration = 20;

const MAX_BODY_BYTES = 4096;

function jsonError(code: keyof typeof EXTRACT_ERROR_MESSAGES, status: number) {
  return Response.json(
    { ok: false, code, message: EXTRACT_ERROR_MESSAGES[code] },
    { status, headers: { "cache-control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonError("INVALID_URL", 400);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return jsonError("INVALID_URL", 400);
  }
  if (raw.length > MAX_BODY_BYTES) {
    return jsonError("INVALID_URL", 413);
  }

  let url: unknown;
  try {
    const body = JSON.parse(raw) as { url?: unknown };
    url = body.url;
  } catch {
    return jsonError("INVALID_URL", 400);
  }
  if (typeof url !== "string" || !url.trim()) {
    return jsonError("INVALID_URL", 400);
  }

  try {
    const result = await extractFromUrl(url);
    return Response.json(
      { ok: true, ...result },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof ExtractError) {
      return Response.json(
        { ok: false, code: error.code, message: EXTRACT_ERROR_MESSAGES[error.code] },
        { status: error.status, headers: { "cache-control": "no-store" } },
      );
    }
    console.error("Unexpected extraction error", error);
    return jsonError("FETCH_FAILED", 502);
  }
}
