import { KEYLESS_PROVIDERS, type ProviderConfig, type ProviderId } from '../settings';
import { createAnthropicProvider } from './anthropic';
import { createClaudeCodeProvider } from './claude-code';
import { createGeminiProvider } from './gemini';
import { createOpenAiCompatibleProvider } from './openai';
import { ConfigError, type AiProvider, type ProviderFactory } from './types';
import { t } from '@/lib/i18n';

const FACTORIES: Record<ProviderId, ProviderFactory> = {
  anthropic: createAnthropicProvider,
  openai: createOpenAiCompatibleProvider(),
  openrouter: createOpenAiCompatibleProvider('https://openrouter.ai/api/v1'),
  gemini: createGeminiProvider,
  custom: createOpenAiCompatibleProvider(),
  claudeCode: createClaudeCodeProvider,
};

export function createProvider(id: ProviderId, config: ProviderConfig): AiProvider {
  if (!KEYLESS_PROVIDERS.includes(id) && !config.apiKey) throw new ConfigError(t('errors.missingApiKey'));
  return FACTORIES[id](config);
}

export { ConfigError, RetryableError } from './types';
export type { AiProvider } from './types';
