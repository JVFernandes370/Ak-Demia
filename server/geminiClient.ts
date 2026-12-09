import { GoogleGenAI, ThinkingLevel, type Schema } from '@google/genai';

export interface StructuredJsonGenerationParams {
  apiKey: string;
  systemInstruction: string;
  promptContents: string;
  responseSchema: Schema;
}

interface ModelCandidate {
  model: string;
  thinkingLevel: ThinkingLevel;
  maxAttempts: number;
}

const MODEL_CANDIDATES: ModelCandidate[] = [
  { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, maxAttempts: 1 },
  { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, maxAttempts: 2 },
  { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, maxAttempts: 1 },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorInfo(err: unknown): { status?: number; message: string } {
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : String(err);
  return { status, message };
}

export function isGeminiAuthError(err: unknown): boolean {
  const { status, message } = getErrorInfo(err);
  return (
    status === 401 ||
    status === 403 ||
    message.includes('API_KEY_INVALID') ||
    message.includes('API key not valid') ||
    message.includes('PERMISSION_DENIED')
  );
}

export function isGeminiRateLimitError(err: unknown): boolean {
  const { status, message } = getErrorInfo(err);
  return status === 429 || message.includes('RESOURCE_EXHAUSTED');
}

export function isGeminiModelNotFoundError(err: unknown): boolean {
  const { status, message } = getErrorInfo(err);
  return (
    status === 404 ||
    message.includes('NOT_FOUND') ||
    message.includes('is not found') ||
    message.includes('is no longer available')
  );
}

export function isGeminiTransientError(err: unknown): boolean {
  const { status, message } = getErrorInfo(err);
  const lower = message.toLowerCase();
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('high demand') ||
    lower.includes('deadline_exceeded') ||
    lower.includes('temporarily') ||
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('fetch failed')
  );
}

export async function generateStructuredJsonWithFallback({
  apiKey,
  systemInstruction,
  promptContents,
  responseSchema,
}: StructuredJsonGenerationParams): Promise<string> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  let lastError: unknown = null;

  for (let i = 0; i < MODEL_CANDIDATES.length; i += 1) {
    const candidate = MODEL_CANDIDATES[i];
    const hasMoreModels = i < MODEL_CANDIDATES.length - 1;

    for (let attempt = 1; attempt <= candidate.maxAttempts; attempt += 1) {
      try {
        const response = await ai.models.generateContent({
          model: candidate.model,
          contents: promptContents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema,
          },
        });

        const text = (response.text || '').trim();
        if (text) {
          return text;
        }
        lastError = new Error('Resposta vazia do modelo Gemini.');
      } catch (candidateErr) {
        lastError = candidateErr;
        const { status, message } = getErrorInfo(candidateErr);
        console.warn(
          `Gemini attempt ${attempt}/${candidate.maxAttempts} failed on ${candidate.model} (${candidate.thinkingLevel}):`,
          status || '',
          message.slice(0, 240),
        );

        // Auth/permission issues won't be resolved by retrying or switching models.
        if (isGeminiAuthError(candidateErr)) {
          throw candidateErr;
        }

        // Unsupported/missing model -> immediately try the next model in the fallback chain.
        if (isGeminiModelNotFoundError(candidateErr)) {
          break;
        }

        // Transient 503/500/504 overload -> short exponential backoff retry, then fall back to next model.
        if (isGeminiTransientError(candidateErr)) {
          if (attempt < candidate.maxAttempts) {
            await sleep(650 * attempt + Math.floor(Math.random() * 250));
            continue;
          }
          if (hasMoreModels) {
            break;
          }
          throw candidateErr;
        }

        // Per-model rate limit (429) -> brief pause and try the next model (separate quota bucket).
        if (isGeminiRateLimitError(candidateErr)) {
          if (hasMoreModels) {
            await sleep(500);
            break;
          }
          throw candidateErr;
        }

        // Other errors (e.g. 400 INVALID_ARGUMENT on thinkingLevel) -> try next candidate if available.
        if (hasMoreModels) {
          break;
        }
        throw candidateErr;
      }
    }
  }

  throw lastError ?? new Error('Não foi possível obter resposta dos modelos Gemini.');
}

export function formatGeminiErrorResponse(
  err: unknown,
  contextLabel: string,
): { status: number; body: { error: string } } {
  const { status, message } = getErrorInfo(err);
  console.error(`Gemini ${contextLabel} error:`, status || '', message);

  if (isGeminiAuthError(err)) {
    return {
      status: 502,
      body: {
        error:
          'Chave da API Gemini inválida ou sem permissão. Confira o valor de GEMINI_API_KEY nas variáveis de ambiente do servidor (sem espaços extras).',
      },
    };
  }

  if (isGeminiRateLimitError(err)) {
    return {
      status: 429,
      body: {
        error:
          'Limite de requisições da chave Gemini atingido momentaneamente. Aguarde 1 minuto e tente novamente.',
      },
    };
  }

  if (isGeminiModelNotFoundError(err)) {
    return {
      status: 502,
      body: {
        error:
          'Modelo Gemini indisponível para a chave configurada. Verifique se a Generative Language API está ativa na sua conta.',
      },
    };
  }

  if (isGeminiTransientError(err)) {
    return {
      status: 503,
      body: {
        error:
          'Os servidores de IA estão temporariamente sobrecarregados (código 503). Aguarde alguns segundos e tente novamente.',
      },
    };
  }

  return {
    status: 502,
    body: {
      error: `Não foi possível gerar ${contextLabel} agora (código ${status || 'erro interno'}). Tente novamente em instantes.`,
    },
  };
}
