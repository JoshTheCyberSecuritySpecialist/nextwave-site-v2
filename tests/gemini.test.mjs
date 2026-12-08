import test from 'node:test';
import assert from 'node:assert/strict';
import { mapGeminiError, resolveGeminiModel, thinkingConfigFor } from '../server/gemini.mjs';
import { ThinkingLevel } from '@google/genai';

test('resolveGeminiModel accepts defaults and known models only', () => {
  assert.equal(resolveGeminiModel(''), 'gemini-3.5-flash-lite');
  assert.equal(resolveGeminiModel('gemini-3.8-flash'), 'gemini-3.8-flash');
  assert.equal(resolveGeminiModel('gemini-2.5-flash'), '');
});

test('thinkingConfigFor omits Flash-Lite and uses LOW for 3.8 Flash', () => {
  assert.equal(thinkingConfigFor('gemini-3.5-flash-lite'), undefined);
  assert.deepEqual(thinkingConfigFor('gemini-3.8-flash'), { thinkingLevel: ThinkingLevel.LOW });
});

test('mapGeminiError surfaces invalid API keys without leaking payloads', () => {
  const invalid = {
    status: 400,
    message: JSON.stringify({
      error: {
        code: 400,
        message: 'API key not valid. Please pass a valid API key.',
        status: 'INVALID_ARGUMENT',
        details: [{ reason: 'API_KEY_INVALID', domain: 'googleapis.com' }],
      },
    }),
  };
  assert.equal(mapGeminiError(invalid), 'Gemini API key is invalid or missing permissions.');

  const missingModel = {
    status: 404,
    message: JSON.stringify({
      error: { code: 404, message: 'models/gemini-old is not found for API version v1beta' },
    }),
  };
  assert.equal(mapGeminiError(missingModel), 'Gemini model is not available for this API key.');

  assert.equal(mapGeminiError({ status: 429, message: 'slow down' }), 'Gemini rate limit reached');
  assert.equal(mapGeminiError(Error('network blew up')), 'Gemini request failed');
});
