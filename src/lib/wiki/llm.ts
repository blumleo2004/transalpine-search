export type ProviderName = 'openai' | 'gemini' | 'mistral';

export interface Provider {
  name: ProviderName;
  apiKey: string;
  model: string;
  baseURL?: string;
}

const CONFIG: Record<ProviderName, { keyEnv: string; model: string; baseURL?: string }> = {
  openai: { keyEnv: 'OPENAI_API_KEY', model: 'gpt-4o-mini' },
  gemini: {
    keyEnv: 'GEMINI_API_KEY',
    model: 'gemini-2.5-flash',
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
  },
  mistral: { keyEnv: 'MISTRAL_API_KEY', model: 'mistral-small-latest', baseURL: 'https://api.mistral.ai/v1' },
};

const ORDER: ProviderName[] = ['openai', 'gemini', 'mistral'];

/** Wählt den LLM-Anbieter anhand der Umgebung; LLM_PROVIDER überschreibt die Reihenfolge, LLM_MODEL das Modell. */
export function pickProvider(env: Record<string, string | undefined>): Provider | null {
  const forced = env.LLM_PROVIDER?.toLowerCase();
  const candidates = forced && (ORDER as string[]).includes(forced) ? [forced as ProviderName] : ORDER;
  for (const name of candidates) {
    const c = CONFIG[name];
    const apiKey = env[c.keyEnv];
    if (apiKey) return { name, apiKey, model: env.LLM_MODEL || c.model, baseURL: c.baseURL };
  }
  return null;
}
