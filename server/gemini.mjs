/** Shared Gemini Developer API helpers for website and blog generation. */

import { GoogleGenAI, ThinkingLevel } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
export const GEMINI_MODELS = new Set([DEFAULT_GEMINI_MODEL, 'gemini-3.8-flash']);

export function resolveGeminiModel(model) {
  if (model == null || model === '') return DEFAULT_GEMINI_MODEL;
  return typeof model === 'string' && GEMINI_MODELS.has(model) ? model : '';
}

/** Prefer omitting thinking for Flash-Lite (API default is MINIMAL). 3.8 Flash rejects MINIMAL. */
export function thinkingConfigFor(model) {
  if (model === 'gemini-3.8-flash') return { thinkingLevel: ThinkingLevel.LOW };
  return undefined;
}

function googleErrorPayload(error) {
  const message = error instanceof Error ? error.message : typeof error?.message === 'string' ? error.message : '';
  if (!message) return null;
  try {
    const parsed = JSON.parse(message);
    return parsed?.error && typeof parsed.error === 'object' ? parsed.error : null;
  } catch {
    return null;
  }
}

/**
 * Maps @google/genai / Google API failures to short owner-safe messages.
 * Never returns raw keys or full upstream payloads.
 */
export function mapGeminiError(error) {
  if (error instanceof Error) {
    if (error.message === 'Gemini rate limit reached') return error.message;
    if (error.message === 'Gemini request failed') return error.message;
    if (error.message === 'Invalid Gemini model') return error.message;
    if (error.message === 'Gemini API key is invalid or missing permissions.') return error.message;
    if (error.message === 'Gemini model is not available for this API key.') return error.message;
  }
  const status = error && typeof error === 'object' ? error.status : undefined;
  if (status === 429) return 'Gemini rate limit reached';

  const payload = googleErrorPayload(error);
  const reason = typeof payload?.details?.[0]?.reason === 'string' ? payload.details[0].reason : '';
  const upstream = typeof payload?.message === 'string' ? payload.message : '';
  const combined = `${reason}\n${upstream}\n${error instanceof Error ? error.message : ''}`;

  if (/API_KEY_INVALID|API key not valid|API_KEY_SERVICE_BLOCKED|PERMISSION_DENIED/i.test(combined)) {
    return 'Gemini API key is invalid or missing permissions.';
  }
  if (/not found|is not found for API version|model.*(does not exist|not supported|not available)/i.test(combined)) {
    return 'Gemini model is not available for this API key.';
  }
  if (/Thinking level MINIMAL is not supported/i.test(combined)) {
    return 'Gemini request failed';
  }
  return 'Gemini request failed';
}

export async function generateGeminiText({
  apiKey,
  model,
  prompt,
  systemInstruction,
  maxOutputTokens,
  responseMimeType,
  responseSchema,
}) {
  const chosen = resolveGeminiModel(model);
  if (!chosen) throw Error('Invalid Gemini model');
  const ai = new GoogleGenAI({
    apiKey,
    vertexai: false,
    httpOptions: { timeout: 50_000, retryOptions: { attempts: 1 } },
  });
  const thinkingConfig = thinkingConfigFor(chosen);
  const response = await ai.models.generateContent({
    model: chosen,
    contents: prompt,
    config: {
      systemInstruction,
      maxOutputTokens,
      ...(responseMimeType ? { responseMimeType } : {}),
      ...(responseSchema ? { responseSchema } : {}),
      ...(thinkingConfig ? { thinkingConfig } : {}),
      abortSignal: AbortSignal.timeout(50_000),
      httpOptions: { timeout: 50_000, retryOptions: { attempts: 1 } },
    },
  });
  return response.text;
}
