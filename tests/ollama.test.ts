import { describe, expect, it } from 'vitest';
import { isEmbeddingModel, ollamaRoot, parseTags } from '@/lib/ollama';

describe('modelli di Ollama', () => {
  it('legge /api/tags, accorcia «:latest» e riconosce gli embedding', () => {
    const models = parseTags({
      models: [
        { name: 'gemma3:4b', size: 3_300_000_000, details: { family: 'gemma3', parameter_size: '4.3B' } },
        { name: 'embeddinggemma-2:latest', size: 1_300_000_000, details: { family: 'gemma3' } },
        { name: 'bge-m3:latest', size: 1_200_000_000, details: { family: 'bert' } },
      ],
    });
    expect(models.map((m) => [m.name, m.embedding])).toEqual([
      ['bge-m3', true],
      ['embeddinggemma-2', true],
      ['gemma3:4b', false],
    ]);
    expect(models.find((m) => m.name === 'gemma3:4b')?.parameterSize).toBe('4.3B');
  });

  it('radice del server dal base URL compatibile OpenAI', () => {
    expect(ollamaRoot('http://localhost:11434/v1/')).toBe('http://localhost:11434');
    expect(isEmbeddingModel('nomic-embed-text')).toBe(true);
    expect(isEmbeddingModel('llama3.2')).toBe(false);
  });
});
