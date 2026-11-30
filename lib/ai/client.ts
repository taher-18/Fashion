// Server-only AI client with a provider switch:
//   AI_PROVIDER=claude (default)  -> Claude API via @anthropic-ai/sdk (ANTHROPIC_API_KEY, ANTHROPIC_MODEL)
//   AI_PROVIDER=groq | openrouter | openai-compatible -> any OpenAI-style chat API over plain fetch
//                                  (AI_API_KEY, AI_MODEL, and AI_BASE_URL for openai-compatible)
// Every answer is requested as JSON and checked with zod; one retry on a messy answer.

import Anthropic from "@anthropic-ai/sdk";
import { cookies } from "next/headers";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

export type AiStatus = { enabled: true } | { enabled: false; reason: string };

/** Per-device switch set on the Settings screen (a cookie, so no database change is needed). */
export const AI_COOKIE = "closet_ai";

type Provider = "claude" | "groq" | "openrouter" | "openai-compatible";
const BASE_URLS: Partial<Record<Provider, string>> = {
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
};
const PROVIDER_NAMES: Record<Provider, string> = {
  claude: "Claude",
  groq: "Groq",
  openrouter: "OpenRouter",
  "openai-compatible": "AI",
};

type Config =
  | { provider: "claude"; key: string; model: string }
  | { provider: Exclude<Provider, "claude">; key: string; model: string; baseUrl: string };

function readConfig(): Config | { error: string } {
  const raw = (process.env.AI_PROVIDER || "claude").trim().toLowerCase();
  if (!["claude", "groq", "openrouter", "openai-compatible"].includes(raw)) {
    return { error: `AI_PROVIDER "${raw}" isn't supported. Use claude, groq, openrouter or openai-compatible.` };
  }
  const provider = raw as Provider;
  if (provider === "claude") {
    const key = process.env.ANTHROPIC_API_KEY;
    const model = process.env.ANTHROPIC_MODEL;
    if (!key) return { error: "Add ANTHROPIC_API_KEY to .env.local to turn it on." };
    if (!model) return { error: "Add ANTHROPIC_MODEL to .env.local (for example claude-sonnet-5-5)." };
    return { provider, key, model };
  }
  const key = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  const baseUrl = (process.env.AI_BASE_URL || BASE_URLS[provider] || "").replace(/\/+$/, "");
  if (!key) return { error: `Add AI_API_KEY (your ${PROVIDER_NAMES[provider]} key) to .env.local to turn it on.` };
  if (!model) return { error: "Add AI_MODEL to .env.local (for Groq: qwen/qwen3.8-27b)." };
  if (!baseUrl) return { error: "Add AI_BASE_URL to .env.local for an openai-compatible provider." };
  return { provider, key, model, baseUrl };
}

/** Whether a provider, key and model are configured, ignoring the Settings switch. */
export function aiConfigured(): AiStatus {
  const cfg = readConfig();
  return "error" in cfg ? { enabled: false, reason: cfg.error } : { enabled: true };
}

/** "Groq · qwen/qwen3.8-27b" for the Settings screen, or null when AI isn't configured. */
export function aiLabel(): string | null {
  const cfg = readConfig();
  return "error" in cfg ? null : `${PROVIDER_NAMES[cfg.provider]} · ${cfg.model}`;
}

export async function aiStatus(): Promise<AiStatus> {
  const configured = aiConfigured();
  if (!configured.enabled) return configured;
  if ((await cookies()).get(AI_COOKIE)?.value === "off") {
    return { enabled: false, reason: "Turn it back on in Settings." };
  }
  return { enabled: true };
}

/** Error with a message that is safe and friendly to show in the UI. */
export class AiError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

/** Thrown for answers worth one retry (bad JSON, schema mismatch, cut off). */
class MessyAnswer extends Error {}

/** Thrown after waiting out a short per-minute rate limit, so the call is tried again. */
class RetryNow extends Error {}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type AskOptions<S extends z.ZodType> = {
  system: string;
  image?: ArrayBuffer;
  text: string;
  schema: S;
  /** "low" for quick tagging, "medium" for judging a fit. */
  effort: "low" | "medium";
  /** Output budget for OpenAI-style providers (Claude uses its own default). */
  maxTokens?: number;
};

// Vercel stops the function at 60 s (maxDuration), so one call gets at most 40 s,
// and a retry only happens if the first try was quick.
const CALL_TIMEOUT_MS = 40_000;
const RETRY_WINDOW_MS = 15_000;

/**
 * One AI call that must come back as JSON matching `schema`.
 * Retries once on a messy answer if there's time, then gives a friendly error.
 */
export async function askJson<S extends z.ZodType>(opts: AskOptions<S>): Promise<z.output<S>> {
  const status = await aiStatus();
  if (!status.enabled) throw new AiError(`AI is off. ${status.reason}`, 503);
  const cfg = readConfig();
  if ("error" in cfg) throw new AiError(`AI is off. ${cfg.error}`, 503);

  const started = Date.now();
  let messyRetries = 0;
  let waitRetries = 0;
  for (;;) {
    try {
      return cfg.provider === "claude" ? await askClaude(cfg, opts) : await askOpenAiStyle(cfg, opts, started);
    } catch (e) {
      if (e instanceof RetryNow && waitRetries < 1) {
        waitRetries++;
        continue;
      }
      if (!(e instanceof MessyAnswer)) throw e;
      if (messyRetries >= 1 || Date.now() - started > RETRY_WINDOW_MS) {
        throw new AiError("The AI gave a messy answer. Try again.", 502);
      }
      messyRetries++;
    }
  }
}

/** Seconds to wait from a 429: the Retry-After header, or "try again in 7.5s" / "1m2s" in the message. */
function retryAfterSeconds(res: Response, message: string): number | null {
  const header = Number(res.headers.get("retry-after"));
  if (Number.isFinite(header) && header > 0) return header;
  const m = message.match(/try again in\s+(?:(\d+)m)?\s*([\d.]+)s/i);
  if (m) return Number(m[1] ?? 0) * 60 + Number(m[2]);
  return null;
}

// ---------- Claude ----------

let claude: Anthropic | null = null;

async function askClaude<S extends z.ZodType>(cfg: { key: string; model: string }, opts: AskOptions<S>): Promise<z.output<S>> {
  // Explicit key and base URL so a stray ANTHROPIC_BASE_URL or CLI profile on the machine is never picked up.
  claude ??= new Anthropic({ apiKey: cfg.key, baseURL: "https://api.anthropic.com", timeout: CALL_TIMEOUT_MS, maxRetries: 0 });
  let response;
  try {
    response = await claude.messages.parse({
      model: cfg.model,
      max_tokens: 16000,
      system: opts.system,
      messages: [
        {
          role: "user",
          content: opts.image
            ? [
                { type: "image", source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(opts.image).toString("base64") } },
                { type: "text", text: opts.text },
              ]
            : [{ type: "text", text: opts.text }],
        },
      ],
      output_config: { effort: opts.effort, format: zodOutputFormat(opts.schema) },
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new AiError("Your Anthropic API key was rejected. Check ANTHROPIC_API_KEY.", 502);
    if (e instanceof Anthropic.NotFoundError) throw new AiError(`"${cfg.model}" isn't a model this key can use. Check ANTHROPIC_MODEL.`, 502);
    if (e instanceof Anthropic.RateLimitError) throw new AiError("The AI is busy right now. Try again in a minute.", 429);
    if (e instanceof Anthropic.BadRequestError) {
      if (/credit balance/i.test(e.message)) throw new AiError("Your Claude API credit has run out. Add credit in the Anthropic Console.", 402);
      throw new AiError(`The AI couldn't read that request: ${e.message}`, 502);
    }
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new AiError("The AI took too long. Try again.", 504);
    if (e instanceof Anthropic.APIConnectionError) throw new AiError("Can't reach the AI right now. Check your connection.", 502);
    if (e instanceof Anthropic.APIError) throw new AiError(`AI error (${e.status}). Try again.`, 502);
    throw new MessyAnswer(); // most likely the JSON failing our schema
  }
  if (response.stop_reason === "refusal") throw new AiError("The AI won't rate this photo. Try a different one.", 422);
  if (response.parsed_output == null) throw new MessyAnswer();
  return response.parsed_output;
}

// ---------- Groq / OpenRouter / any OpenAI-style chat API ----------

async function askOpenAiStyle<S extends z.ZodType>(
  cfg: { provider: Exclude<Provider, "claude">; key: string; model: string; baseUrl: string },
  opts: AskOptions<S>,
  started: number,
): Promise<z.output<S>> {
  const name = PROVIDER_NAMES[cfg.provider];
  const { $schema: _ignored, ...schema } = z.toJSONSchema(opts.schema) as Record<string, unknown>;
  void _ignored;

  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: [
      { role: "system", content: opts.system },
      {
        role: "user",
        content: opts.image
          ? [
              { type: "text", text: opts.text },
              { type: "image_url", image_url: { url: `data:image/jpeg;base64,${Buffer.from(opts.image).toString("base64")}` } },
            ]
          : opts.text,
      },
    ],
    // Best-effort schema mode (strict is only for text models on Groq); zod checks the result anyway.
    response_format: { type: "json_schema", json_schema: { name: "result", strict: false, schema } },
    max_completion_tokens: opts.maxTokens ?? 2000,
  };
  if (cfg.provider === "groq") {
    // Qwen on Groq is a reasoning model: JSON mode needs the reasoning hidden. Keep thinking short so a
    // rating fits the free tier's tokens-per-minute limit.
    body.reasoning_format = "hidden";
    body.reasoning_effort = opts.effort === "low" ? "none" : "low";
  }

  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      // Never run past ~55 s in total, even after waiting out a rate limit.
      signal: AbortSignal.timeout(Math.max(5_000, Math.min(CALL_TIMEOUT_MS, 55_000 - (Date.now() - started)))),
    });
  } catch (e) {
    if ((e as Error).name === "TimeoutError") throw new AiError("The AI took too long. Try again.", 504);
    throw new AiError(`Can't reach ${name} right now. Check your connection.`, 502);
  }

  const data = (await res.json().catch(() => null)) as {
    choices?: { message?: { content?: string | null }; finish_reason?: string }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_time?: number };
    error?: { message?: string; code?: string; type?: string };
  } | null;
  if (process.env.NODE_ENV !== "production") {
    const u = data?.usage;
    console.info(`[ai] ${name} ${res.status} in=${u?.prompt_tokens ?? "?"} out=${u?.completion_tokens ?? "?"} ${Date.now() - started}ms`);
  }

  if (!res.ok) {
    const msg = data?.error?.message ?? "";
    const code = `${data?.error?.code ?? ""} ${data?.error?.type ?? ""}`;
    if (res.status === 401 || res.status === 403) throw new AiError(`Your ${name} API key was rejected. Check AI_API_KEY.`, 502);
    if (res.status === 404 || /model_not_found|does not exist|decommissioned/i.test(code + msg)) {
      throw new AiError(`"${cfg.model}" isn't available on ${name}. Check AI_MODEL.`, 502);
    }
    if (res.status === 429) {
      if (/per day|\bRPD\b|\bTPD\b/i.test(msg)) {
        throw new AiError(`You've used today's free ${name} limit. It resets tomorrow; everything else still works.`, 429);
      }
      // Per-minute limits refill within seconds: wait it out once if it fits in Vercel's 60 s
      // (Groq answers in a few seconds, so up to ~40 s of waiting still finishes in time).
      const wait = retryAfterSeconds(res, msg);
      if (wait !== null && wait <= 40 && Date.now() - started + wait * 1000 < 45_000) {
        await sleep(wait * 1000 + 300);
        throw new RetryNow();
      }
      throw new AiError(`${name}'s free per-minute limit is busy. Try again in ${Math.ceil(wait ?? 30)} seconds.`, 429);
    }
    if (res.status === 413) throw new AiError(`That request is too big for ${name}'s free limit. Try again in a minute.`, 413);
    if (res.status === 400 && /json|schema|validate/i.test(code + msg)) throw new MessyAnswer();
    if (res.status === 400) throw new AiError(`${name} couldn't read that request: ${msg || "bad request"}`, 502);
    throw new AiError(`AI error (${res.status}). Try again.`, 502);
  }

  const choice = data?.choices?.[0];
  const content = choice?.message?.content ?? "";
  if (choice?.finish_reason === "content_filter") throw new AiError("The AI won't rate this photo. Try a different one.", 422);
  if (!content) throw new MessyAnswer();

  // Some models still wrap JSON in fences or leave a <think> block; strip both before parsing.
  const cleaned = content
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^\s*```(?:json)?\s*/i, "")
    .replace(/\s*```\s*$/, "")
    .trim();
  let json: unknown;
  try {
    json = JSON.parse(cleaned);
  } catch {
    throw new MessyAnswer();
  }
  const parsed = opts.schema.safeParse(json);
  if (!parsed.success) throw new MessyAnswer();
  return parsed.data;
}
