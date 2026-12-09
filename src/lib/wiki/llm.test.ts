import test from 'node:test';
import assert from 'node:assert/strict';
import { pickProvider } from './llm';

test('pickProvider: Reihenfolge openai > gemini > mistral', () => {
  assert.equal(pickProvider({ OPENAI_API_KEY: 'a', GEMINI_API_KEY: 'b' })!.model, 'gpt-4o-mini');
  const g = pickProvider({ GEMINI_API_KEY: 'b', MISTRAL_API_KEY: 'c' })!;
  assert.equal(g.name, 'gemini');
  assert.equal(g.model, 'gemini-2.5-flash');
  assert.equal(g.baseURL, 'https://generativelanguage.googleapis.com/v1beta/openai/');
  const m = pickProvider({ MISTRAL_API_KEY: 'c' })!;
  assert.equal(m.model, 'mistral-small-latest');
  assert.equal(m.baseURL, 'https://api.mistral.ai/v1');
});

test('pickProvider: LLM_PROVIDER überschreibt', () => {
  assert.equal(pickProvider({ LLM_PROVIDER: 'mistral', OPENAI_API_KEY: 'a', MISTRAL_API_KEY: 'c' })!.name, 'mistral');
});

test('pickProvider: ohne Schlüssel null', () => {
  assert.equal(pickProvider({}), null);
  assert.equal(pickProvider({ LLM_PROVIDER: 'gemini', OPENAI_API_KEY: 'a' }), null);
});

test('pickProvider: LLM_MODEL überschreibt das Modell', () => {
  const p = pickProvider({ MISTRAL_API_KEY: 'c', LLM_MODEL: 'mistral-large-latest' })!;
  assert.equal(p.model, 'mistral-large-latest');
  assert.equal(p.baseURL, 'https://api.mistral.ai/v1');
  assert.equal(pickProvider({ MISTRAL_API_KEY: 'c', LLM_MODEL: '' })!.model, 'mistral-small-latest');
});
