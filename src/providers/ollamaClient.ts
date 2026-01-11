/**
 * Ollama API Client
 * Implements POST /api/chat with JSON schema format support
 */

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaChatOptions {
  temperature?: number;
  top_p?: number;
  num_predict?: number;
  num_ctx?: number;
}

export interface OllamaChatRequest {
  model: string;
  messages: OllamaChatMessage[];
  stream: boolean;
  options?: OllamaChatOptions;
  format?: 'json' | object; // Can be "json" or a JSON schema object
}

export interface OllamaChatResponse {
  model: string;
  created_at: string;
  message: {
    role: string;
    content: string;
  };
  done: boolean;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

export interface OllamaClientConfig {
  endpoint: string;
  timeout?: number; // in milliseconds
}

export class OllamaClient {
  private readonly endpoint: string;
  private readonly timeout: number;

  constructor(config: OllamaClientConfig) {
    this.endpoint = config.endpoint.replace(/\/$/, ''); // Remove trailing slash
    this.timeout = config.timeout ?? 300000; // 5 minutes default
  }

  /**
   * Send a chat request to Ollama
   * POST /api/chat
   */
  async chat(request: OllamaChatRequest): Promise<OllamaChatResponse> {
    const url = `${this.endpoint}/api/chat`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new OllamaError(
          `Ollama API error: ${response.status} ${response.statusText}`,
          response.status,
          errorText
        );
      }

      const data = await response.json() as OllamaChatResponse;
      return data;
    } catch (error) {
      if (error instanceof OllamaError) {
        throw error;
      }
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new OllamaError('Request timed out', 408);
        }
        throw new OllamaError(`Network error: ${error.message}`, 0);
      }
      throw new OllamaError('Unknown error occurred', 0);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Build a chat request with deterministic defaults
   */
  buildChatRequest(
    model: string,
    messages: OllamaChatMessage[],
    schema?: object,
    options?: Partial<OllamaChatOptions>
  ): OllamaChatRequest {
    const defaultOptions: OllamaChatOptions = {
      temperature: 0,
      top_p: 1,
      num_predict: 2048,
      num_ctx: 8192,
    };

    const request: OllamaChatRequest = {
      model,
      messages,
      stream: false,
      options: { ...defaultOptions, ...options },
    };

    if (schema) {
      request.format = schema;
    }

    return request;
  }
}

export class OllamaError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly responseBody?: string
  ) {
    super(message);
    this.name = 'OllamaError';
  }
}

export default OllamaClient;
