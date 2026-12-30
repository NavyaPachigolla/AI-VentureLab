import { safeParseJsonObject } from "@/lib/agents/json";
import type {
  LlmClient,
  LlmError,
  LlmJsonRequest,
  LlmJsonResult,
  LlmProviderOptions,
} from "@/lib/agents/llm/types";
import {
  fetchWithTimeout,
  getEnv,
  isTimeoutError,
} from "@/lib/research/http";

const DEFAULT_LLM_TIMEOUT_MS = 25_000;
const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const DEFAULT_OPENAI_COMPAT_BASE_URL = "https://api.groq.com/openai/v1";
const DEFAULT_OPENAI_COMPAT_MODEL = "llama-3.3-70b-versatile";

type ResolvedConfig =
  | {
      ok: true;
      provider: "gemini";
      apiKey: string;
      model: string;
      endpoint: string;
    }
  | {
      ok: true;
      provider: "openai_compatible";
      apiKey: string;
      model: string;
      endpoint: string;
    }
  | {
      ok: false;
      provider: string;
      error: LlmError;
    };

function resolveLlmConfig(
  env: Record<string, string | undefined> | undefined
): ResolvedConfig {
  const requested = (getEnv(env, "LLM_PROVIDER") ?? "gemini").toLowerCase();

  if (requested === "gemini") {
    const apiKey = getEnv(env, "GEMINI_API_KEY");
    const model = getEnv(env, "GEMINI_MODEL") ?? DEFAULT_GEMINI_MODEL;

    if (!apiKey) {
      return {
        ok: false,
        provider: "gemini",
        error: {
          code: "MISSING_CREDENTIALS",
          message:
            "Gemini LLM provider is not configured. Set GEMINI_API_KEY on the server (Google AI Studio offers a free tier).",
          retryable: false,
        },
      };
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    return { ok: true, provider: "gemini", apiKey, model, endpoint };
  }

  if (requested === "openai_compatible" || requested === "groq" || requested === "openai") {
    const apiKey =
      getEnv(env, "LLM_API_KEY") ??
      getEnv(env, "GROQ_API_KEY") ??
      getEnv(env, "OPENAI_API_KEY");
    const baseUrl = (
      getEnv(env, "LLM_BASE_URL") ??
      (requested === "openai"
        ? "https://api.openai.com/v1"
        : DEFAULT_OPENAI_COMPAT_BASE_URL)
    ).replace(/\/+$/, "");
    const model = getEnv(env, "LLM_MODEL") ?? DEFAULT_OPENAI_COMPAT_MODEL;

    if (!apiKey) {
      return {
        ok: false,
        provider: "openai_compatible",
        error: {
          code: "MISSING_CREDENTIALS",
          message:
            "OpenAI-compatible LLM provider is not configured. Set LLM_API_KEY (and optional LLM_BASE_URL / LLM_MODEL) on the server.",
          retryable: false,
        },
      };
    }

    return {
      ok: true,
      provider: "openai_compatible",
      apiKey,
      model,
      endpoint: `${baseUrl}/chat/completions`,
    };
  }

  return {
    ok: false,
    provider: requested,
    error: {
      code: "UNSUPPORTED_PROVIDER",
      message: `Unsupported LLM_PROVIDER "${requested}". Use "gemini" or "openai_compatible".`,
      retryable: false,
    },
  };
}

function classifyHttpError(provider: string, status: number): LlmError {
  if (status === 429) {
    return {
      code: "RATE_LIMITED",
      message: `${provider} LLM API rate limit exceeded.`,
      status,
      retryable: true,
    };
  }
  if (status === 401 || status === 403) {
    return {
      code: "AUTH_ERROR",
      message: `${provider} LLM API rejected the configured server API key.`,
      status,
      retryable: false,
    };
  }
  const retryable = status === 502 || status === 503 || status === 504;
  return {
    code: "HTTP_ERROR",
    message: `${provider} LLM API returned HTTP ${status}.`,
    status,
    retryable,
  };
}

function extractGeminiText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const candidates = (payload as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const parts = (
    candidates[0] as { content?: { parts?: Array<{ text?: unknown }> } }
  )?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) return null;
  const text = parts
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .join("")
    .trim();
  return text || null;
}

function extractOpenAiCompatText(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const content = (
    choices[0] as { message?: { content?: unknown } }
  )?.message?.content;
  if (typeof content !== "string") return null;
  const trimmed = content.trim();
  return trimmed || null;
}

async function delay(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export function createLlmClient(options: LlmProviderOptions = {}): LlmClient {
  const config = resolveLlmConfig(options.env);
  const defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;
  const defaultMaxRetries = options.defaultMaxRetries ?? 1;

  return {
    provider: config.provider,
    model: config.ok ? config.model : null,
    isConfigured() {
      return config.ok;
    },
    async generateJson(request: LlmJsonRequest): Promise<LlmJsonResult> {
      if (!config.ok) {
        return {
          ok: false,
          provider: config.provider,
          model: null,
          error: config.error,
          attempts: 0,
        };
      }

      const timeoutMs = request.timeoutMs ?? defaultTimeoutMs;
      const maxRetries = Math.max(
        0,
        Math.min(2, request.maxRetries ?? defaultMaxRetries)
      );

      let lastError: LlmError = {
        code: "NETWORK_ERROR",
        message: "LLM request failed.",
        retryable: false,
      };

      for (let attempt = 1; attempt <= maxRetries + 1; attempt += 1) {
        try {
          let response: Response;

          if (config.provider === "gemini") {
            response = await fetchWithTimeout(
              config.endpoint,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-goog-api-key": config.apiKey,
                },
                body: JSON.stringify({
                  systemInstruction: {
                    parts: [{ text: request.systemPrompt }],
                  },
                  contents: [
                    {
                      role: "user",
                      parts: [{ text: request.userPrompt }],
                    },
                  ],
                  generationConfig: {
                    temperature: request.temperature ?? 0.2,
                    maxOutputTokens: request.maxOutputTokens ?? 2048,
                    responseMimeType: "application/json",
                  },
                }),
              },
              { timeoutMs, fetchImpl: options.fetchImpl }
            );
          } else {
            response = await fetchWithTimeout(
              config.endpoint,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${config.apiKey}`,
                },
                body: JSON.stringify({
                  model: config.model,
                  temperature: request.temperature ?? 0.2,
                  max_tokens: request.maxOutputTokens ?? 2048,
                  response_format: { type: "json_object" },
                  messages: [
                    { role: "system", content: request.systemPrompt },
                    { role: "user", content: request.userPrompt },
                  ],
                }),
              },
              { timeoutMs, fetchImpl: options.fetchImpl }
            );
          }

          if (!response.ok) {
            lastError = classifyHttpError(config.provider, response.status);
            if (lastError.retryable && attempt <= maxRetries) {
              await delay(250 * attempt);
              continue;
            }
            return {
              ok: false,
              provider: config.provider,
              model: config.model,
              error: lastError,
              attempts: attempt,
            };
          }

          let rawJson: unknown;
          try {
            rawJson = await response.json();
          } catch {
            return {
              ok: false,
              provider: config.provider,
              model: config.model,
              error: {
                code: "INVALID_RESPONSE",
                message: `${config.provider} LLM API returned malformed JSON envelope.`,
                retryable: false,
              },
              attempts: attempt,
            };
          }

          const rawText =
            config.provider === "gemini"
              ? extractGeminiText(rawJson)
              : extractOpenAiCompatText(rawJson);

          if (!rawText) {
            return {
              ok: false,
              provider: config.provider,
              model: config.model,
              error: {
                code: "INVALID_RESPONSE",
                message: `${config.provider} LLM API returned an empty completion.`,
                retryable: false,
              },
              attempts: attempt,
            };
          }

          const parsedObject = safeParseJsonObject(rawText);
          if (!parsedObject) {
            return {
              ok: false,
              provider: config.provider,
              model: config.model,
              error: {
                code: "INVALID_RESPONSE",
                message: `${config.provider} LLM output was not valid structured JSON.`,
                retryable: false,
              },
              attempts: attempt,
            };
          }

          return {
            ok: true,
            provider: config.provider,
            model: config.model,
            data: parsedObject,
            rawText,
            attempts: attempt,
          };
        } catch (error) {
          if (isTimeoutError(error)) {
            return {
              ok: false,
              provider: config.provider,
              model: config.model,
              error: {
                code: "TIMEOUT",
                message: `${config.provider} LLM request timed out after ${timeoutMs}ms.`,
                retryable: false,
              },
              attempts: attempt,
            };
          }

          lastError = {
            code: "NETWORK_ERROR",
            message: `Unable to reach ${config.provider} LLM API.`,
            retryable: true,
          };

          if (attempt <= maxRetries) {
            await delay(250 * attempt);
            continue;
          }
        }
      }

      return {
        ok: false,
        provider: config.provider,
        model: config.model,
        error: lastError,
        attempts: maxRetries + 1,
      };
    },
  };
}
