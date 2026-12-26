import "server-only";

import dns from "node:dns";
import type { LookupAddress } from "node:dns";
import type { LookupFunction } from "node:net";
import { Agent, fetch as undiciFetch } from "undici";
import {
  extractArticleFromHtml,
  type ExtractedArticle,
} from "./readable";
import {
  isPublicIp,
  normalizeInputUrl,
  stripIpv6Brackets,
} from "./url-safety";

const FETCH_TIMEOUT_MS = 10_000;
const MAX_REDIRECTS = 4;
const MAX_HTML_BYTES = 2_000_000;
const USER_AGENT =
  "Mozilla/5.0 (compatible; TypewrightReader/1.0; a reader-mode typing test)";

export type ExtractErrorCode =
  | "INVALID_URL"
  | "UNSAFE_URL"
  | "FETCH_FAILED"
  | "TIMEOUT"
  | "TOO_LARGE"
  | "UNSUPPORTED_CONTENT"
  | "BLOCKED"
  | "HTTP_ERROR"
  | "TOO_SHORT";

const ERROR_STATUS: Record<ExtractErrorCode, number> = {
  INVALID_URL: 400,
  UNSAFE_URL: 400,
  FETCH_FAILED: 502,
  TIMEOUT: 504,
  TOO_LARGE: 413,
  UNSUPPORTED_CONTENT: 415,
  BLOCKED: 502,
  HTTP_ERROR: 502,
  TOO_SHORT: 422,
};

export const EXTRACT_ERROR_MESSAGES: Record<ExtractErrorCode, string> = {
  INVALID_URL: "That does not look like a web address. Try a full link such as https://example.com/article.",
  UNSAFE_URL: "For safety, only public web pages can be read. Local and private network addresses are blocked.",
  FETCH_FAILED: "The page could not be reached. Check the link or try another article.",
  TIMEOUT: "The site took too long to respond. Try again, or choose another page.",
  TOO_LARGE: "That page is too large to read. Try a shorter article.",
  UNSUPPORTED_CONTENT: "That link is not an HTML article. Paste a link to a normal web page.",
  BLOCKED: "That site would not let the reader in. It may require a login or block automated access.",
  HTTP_ERROR: "The site returned an error instead of an article. Try another page.",
  TOO_SHORT: "The reader could not find enough article text on that page. It may be mostly video, images, or interactive content.",
};

export class ExtractError extends Error {
  readonly code: ExtractErrorCode;
  readonly status: number;

  constructor(code: ExtractErrorCode, detail?: string) {
    super(detail ? `${EXTRACT_ERROR_MESSAGES[code]} (${detail})` : EXTRACT_ERROR_MESSAGES[code]);
    this.name = "ExtractError";
    this.code = code;
    this.status = ERROR_STATUS[code];
  }
}

export type ExtractResponse = ExtractedArticle & {
  url: string;
  requestedUrl: string;
};

function publicMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function resolvePublicAddresses(hostname: string): Promise<LookupAddress[]> {
  const cleanHost = stripIpv6Brackets(hostname);
  let addresses: LookupAddress[];
  try {
    addresses = await dns.promises.lookup(cleanHost, { all: true, verbatim: true });
  } catch {
    throw new ExtractError("FETCH_FAILED", "DNS lookup failed");
  }
  if (addresses.length === 0) {
    throw new ExtractError("FETCH_FAILED", "No addresses found");
  }
  if (addresses.some((entry) => !isPublicIp(entry.address))) {
    throw new ExtractError("UNSAFE_URL", "Non-public address");
  }
  return addresses;
}

/**
 * A connector-level lookup that re-checks every address at connection time.
 * The pre-flight check plus this lookup closes the DNS-rebinding gap between
 * "we validated the hostname" and "the socket actually connects".
 */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  const cleanHost = stripIpv6Brackets(hostname);
  dns.lookup(cleanHost, { all: true, verbatim: true }, (error, addresses) => {
    if (error) {
      callback(error, []);
      return;
    }
    if (!addresses.length || addresses.some((entry) => !isPublicIp(entry.address))) {
      const blocked = new Error("Blocked connection to a non-public address") as NodeJS.ErrnoException;
      blocked.code = "ETYPECRIGHT_BLOCKED";
      callback(blocked, []);
      return;
    }
    if (options.all) {
      callback(null, addresses);
    } else {
      callback(null, addresses[0].address, addresses[0].family);
    }
  });
};

function decodeHtml(bytes: Uint8Array, contentType: string): string {
  const charsetMatch = /charset\s*=\s*["']?([^;"'\s]+)/i.exec(contentType);
  const label = charsetMatch?.[1] ?? "utf-8";
  try {
    return new TextDecoder(label).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

async function readCappedBody(
  body: ReadableStream<Uint8Array> | null,
  signal: AbortSignal,
): Promise<Uint8Array> {
  if (!body) return new Uint8Array();
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      if (signal.aborted) throw new ExtractError("TIMEOUT");
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_HTML_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new ExtractError("TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

function classifyHttpStatus(status: number): ExtractError {
  if (status === 401 || status === 403 || status === 429) {
    return new ExtractError("BLOCKED", `HTTP ${status}`);
  }
  return new ExtractError("HTTP_ERROR", `HTTP ${status}`);
}

/**
 * Fetches a public HTML page with SSRF protections, follows a small number of
 * redirects, then hands the HTML to the Readability extractor.
 */
export async function extractFromUrl(rawUrl: string): Promise<ExtractResponse> {
  const requestedUrl = normalizeInputUrl(rawUrl);
  if (!requestedUrl) throw new ExtractError("INVALID_URL");
  requestedUrl.hash = "";

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  const agent = new Agent({
    connect: { lookup: safeLookup, timeout: FETCH_TIMEOUT_MS },
  });

  try {
    let current = requestedUrl;
    let htmlResponse: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await resolvePublicAddresses(current.hostname);

      let response;
      try {
        response = await undiciFetch(current, {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          dispatcher: agent,
          headers: {
            "user-agent": USER_AGENT,
            accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
            "accept-language": "en-US,en;q=0.8",
          },
        });
      } catch (error) {
        if (controller.signal.aborted) throw new ExtractError("TIMEOUT");
        const message = publicMessage(error);
        if (message.includes("ETYPECRIGHT_BLOCKED") || message.includes("non-public")) {
          throw new ExtractError("UNSAFE_URL", "Blocked at connection time");
        }
        throw new ExtractError("FETCH_FAILED", message);
      }

      const status = response.status;
      if (status >= 300 && status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => undefined);
        if (!location) throw new ExtractError("HTTP_ERROR", "Redirect without a location");
        if (hop === MAX_REDIRECTS) throw new ExtractError("HTTP_ERROR", "Too many redirects");

        let next: URL;
        try {
          next = new URL(location, current);
        } catch {
          throw new ExtractError("HTTP_ERROR", "Invalid redirect");
        }
        const validated = normalizeInputUrl(next.href);
        if (!validated) throw new ExtractError("UNSAFE_URL", "Unsupported redirect");
        validated.hash = "";
        current = validated;
        continue;
      }

      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw classifyHttpStatus(status);
      }

      const contentType = response.headers.get("content-type") ?? "";
      const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
      if (mime !== "text/html" && mime !== "application/xhtml+xml") {
        await response.body?.cancel().catch(() => undefined);
        throw new ExtractError("UNSUPPORTED_CONTENT", mime || "missing content type");
      }

      const declaredLength = Number(response.headers.get("content-length") ?? "0");
      if (Number.isFinite(declaredLength) && declaredLength > MAX_HTML_BYTES) {
        await response.body?.cancel().catch(() => undefined);
        throw new ExtractError("TOO_LARGE");
      }

      htmlResponse = response as unknown as Response;
      const bytes = await readCappedBody(
        response.body as unknown as ReadableStream<Uint8Array> | null,
        controller.signal,
      );
      const html = decodeHtml(bytes, contentType);
      const article = extractArticleFromHtml(html, current.href);
      if (!article) throw new ExtractError("TOO_SHORT");

      return {
        ...article,
        url: current.href,
        requestedUrl: requestedUrl.href,
      };
    }

    // The loop only exits via return or throw in practice; this is a guard.
    if (!htmlResponse) throw new ExtractError("FETCH_FAILED", "Too many redirects");
    throw new ExtractError("FETCH_FAILED");
  } finally {
    clearTimeout(timeout);
    await agent.close().catch(() => undefined);
  }
}
