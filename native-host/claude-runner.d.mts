export interface AnalyzeRequest {
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  model?: string | null;
  effort?: string | null;
}
export const TIMEOUT_MS: number;
export function validateRequest(req: unknown): void;
export function buildArgs(req: AnalyzeRequest): string[];
export function parseClaudeOutput(stdout: string): { data: unknown; model: string | null };
export function runClaude(claudePath: string, req: AnalyzeRequest, opts?: { timeoutMs?: number }): Promise<{ data: unknown; model: string | null }>;
export function claudeVersion(claudePath: string): Promise<string>;
