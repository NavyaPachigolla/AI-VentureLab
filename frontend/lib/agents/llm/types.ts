import type { FetchLike } from "@/lib/research/types";

export type LlmProviderName = "gemini" | "openai_compatible";

export type LlmErrorCode =
  | "MISSING_CREDENTIALS"
  | "UNSUPPORTED_PROVIDER"
  | "RATE_LIMITED"
  | "AUTH_ERROR"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "HTTP_ERROR"
  | "INVALID_RESPONSE";

export type LlmError = {
  code: LlmErrorCode;
  message: string;
  status?: number;
  retryable: boolean;
};

export type LlmJsonRequest = {
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
};

export type LlmJsonResult =
  | {
      ok: true;
      provider: string;
      model: string;
      data: Record<string, unknown>;
      rawText: string;
      attempts: number;
    }
  | {
      ok: false;
      provider: string;
      model: string | null;
      error: LlmError;
      attempts: number;
    };

export interface LlmClient {
  readonly provider: string;
  readonly model: string | null;
  isConfigured(): boolean;
  generateJson(request: LlmJsonRequest): Promise<LlmJsonResult>;
}

export type LlmProviderOptions = {
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
  defaultTimeoutMs?: number;
  defaultMaxRetries?: number;
};
