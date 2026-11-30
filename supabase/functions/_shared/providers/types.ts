/**
 * Provider-independent AI interface. The rest of the system only talks to `AIProvider`,
 * so adding Claude, OpenAI, Groq, OpenRouter or Ollama means adding one adapter file.
 */

export type ProviderId = 'gemini' | 'claude' | 'openai' | 'groq' | 'openrouter' | 'ollama';

export interface AIInputPart {
  kind: 'text' | 'image';
  text?: string;
  mimeType?: string;
  /** base64 without data: prefix */
  data?: string;
}

export interface AIRequest {
  model: string;
  system: string;
  parts: AIInputPart[];
  temperature: number;
  /** Ask the provider for JSON output where supported. */
  json: boolean;
  maxOutputTokens?: number;
}

export interface AIResponse {
  text: string;
  inputTokens: number | null;
  outputTokens: number | null;
  model: string;
}

export interface AIModelInfo {
  id: string;
  label: string;
}

export type AIErrorCode =
  | 'not_configured'
  | 'invalid_credentials'
  | 'quota_exceeded'
  | 'unavailable'
  | 'bad_request'
  | 'blocked'
  | 'invalid_response'
  | 'timeout'
  | 'unsupported_provider'
  | 'rate_limited'
  | 'unknown';

export class AIError extends Error {
  constructor(public code: AIErrorCode, message: string, public status = 502) {
    super(message);
  }
}

export interface AIProvider {
  id: ProviderId;
  isConfigured(): boolean;
  /** Masked hint such as "…a1B2", never the key. */
  keyHint(): string | null;
  generate(req: AIRequest): Promise<AIResponse>;
  listModels(): Promise<AIModelInfo[]>;
}
