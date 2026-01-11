/**
 * Ollama Model Information
 * Implements GET /api/tags and POST /api/show
 */

export interface OllamaModelDetails {
  parent_model?: string;
  format?: string;
  family?: string;
  families?: string[];
  parameter_size?: string;
  quantization_level?: string;
}

export interface OllamaModel {
  name: string;
  model: string;
  modified_at: string;
  size: number;
  digest: string;
  details: OllamaModelDetails;
}

export interface OllamaTagsResponse {
  models: OllamaModel[];
}

export interface OllamaShowResponse {
  modelfile?: string;
  parameters?: string;
  template?: string;
  details?: OllamaModelDetails;
  model_info?: Record<string, unknown>;
  capabilities?: string[];
}

export interface ModelInfo {
  name: string;
  digest: string;
  size: number;
  modified_at: string;
  details: OllamaModelDetails;
  extended?: OllamaShowResponse;
}

export class OllamaModelInfoClient {
  private readonly endpoint: string;
  private readonly timeout: number;

  constructor(endpoint: string, timeout: number = 30000) {
    this.endpoint = endpoint.replace(/\/$/, '');
    this.timeout = timeout;
  }

  /**
   * List all available models
   * GET /api/tags
   */
  async listModels(): Promise<OllamaModel[]> {
    const url = `${this.endpoint}/api/tags`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Failed to list models: ${response.status} ${response.statusText}`);
      }

      const data = await response.json() as OllamaTagsResponse;
      return data.models || [];
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Get detailed information about a specific model
   * POST /api/show
   */
  async showModel(modelName: string): Promise<OllamaShowResponse> {
    const url = `${this.endpoint}/api/show`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model: modelName }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Failed to show model: ${response.status} ${response.statusText}`);
      }

      return await response.json() as OllamaShowResponse;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Find a model by name from the list of available models
   */
  async findModel(modelName: string): Promise<OllamaModel | undefined> {
    const models = await this.listModels();
    return models.find(
      (m) => m.name === modelName || m.model === modelName
    );
  }

  /**
   * Get complete model info including extended details
   */
  async getModelInfo(modelName: string): Promise<ModelInfo | undefined> {
    const model = await this.findModel(modelName);
    if (!model) {
      return undefined;
    }

    try {
      const extended = await this.showModel(modelName);
      return {
        name: model.name,
        digest: model.digest,
        size: model.size,
        modified_at: model.modified_at,
        details: model.details,
        extended,
      };
    } catch {
      // If showModel fails, return basic info without extended
      return {
        name: model.name,
        digest: model.digest,
        size: model.size,
        modified_at: model.modified_at,
        details: model.details,
      };
    }
  }

  /**
   * Check if Ollama is running and accessible
   */
  async isAvailable(): Promise<boolean> {
    try {
      await this.listModels();
      return true;
    } catch {
      return false;
    }
  }
}

export default OllamaModelInfoClient;
