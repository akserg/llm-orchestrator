# MVP Ollama Spec v0.1

This document describes the MVP implementation of the local-orchestrator using Ollama as the LLM backend.

## Ollama API Integration

### Endpoints Used

1. **GET /api/tags** - List available models
   - Used during `init` to verify models exist and capture digests
   - Returns model name, digest, size, and details

2. **POST /api/show** - Get model details
   - Optional but recommended for capturing detailed model info
   - Returns parameter_size, quantization_level, context_length

3. **POST /api/chat** - Generate chat completions
   - Main inference endpoint for planner and executor
   - Uses `stream: false` for complete responses
   - Uses `format` with JSON schema for structured output

### Request Format

```json
{
  "model": "qwen2.5:14b",
  "messages": [
    {"role": "system", "content": "..."},
    {"role": "user", "content": "..."}
  ],
  "stream": false,
  "options": {
    "temperature": 0,
    "top_p": 1,
    "num_predict": 2048,
    "num_ctx": 8192
  },
  "format": { /* JSON schema object */ }
}
```

### Response Format

```json
{
  "model": "qwen2.5:14b",
  "created_at": "2024-01-01T00:00:00Z",
  "message": {
    "role": "assistant",
    "content": "{ ... JSON output ... }"
  },
  "done": true,
  "total_duration": 1234567890,
  "eval_count": 100
}
```

## Determinism Settings

The orchestrator enforces deterministic behavior:

- `temperature: 0` - No randomness in sampling
- `top_p: 1` - Consider all tokens
- `num_predict: 2048` - Maximum output tokens
- `num_ctx: 8192` - Context window size

These settings are stored in the run manifest and sent with every request.

## JSON Schema Enforcement

Ollama supports `format` parameter with a JSON schema object to constrain output.
The orchestrator provides the appropriate schema for each role:

- Planner: `plan.schema.json`
- Executor: `execute-result.schema.json`

This ensures the model output can be parsed and validated reliably.

## Model Digest Tracking

For reproducibility, the orchestrator records:

- Model name as specified by user
- Model digest from `/api/tags` (SHA256 of model weights)
- Model size and quantization details
- Context length and other capabilities

This allows reproducing the exact model version used for any run.

## Error Handling

1. **Model not found**: Actionable error suggesting `ollama pull <model>`
2. **Invalid JSON output**: Raw response saved to `.raw.txt` file
3. **Schema validation failure**: Detailed error messages with field paths
4. **Connection errors**: Clear message about Ollama availability

## Offline-Only Policy

The orchestrator is designed for fully offline operation:

- No external API calls
- No web access
- All resources (prompts, schemas) bundled locally
- Model weights stored locally via Ollama

## Version Tracking

- Pack version: `core@0.1.0`
- Schema versions: `draft-07`
- Orchestrator version: `0.1.0`

All versions are recorded in the run manifest for future compatibility.
