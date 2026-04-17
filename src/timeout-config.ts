// Model-aware timeout configuration in milliseconds
export const MODEL_TIMEOUTS: Record<string, number> = {
  deep_research: 21_600_000, // 6 hours
  o3: 600_000,               // 10 minutes
  'o3-mini': 300_000,        // 5 minutes
  o1: 300_000,               // 5 minutes
  'o1-mini': 180_000,        // 3 minutes
  'gpt-4.5': 240_000,        // 4 minutes
  'gpt-4o': 120_000,         // 2 minutes
  'gpt-4o-mini': 90_000,     // 1.5 minutes
  auto: 120_000,             // 2 minutes
  default: 120_000,          // 2 minutes
};

export function getTimeoutForModel(model?: string): number {
  if (!model) return MODEL_TIMEOUTS.default;
  return MODEL_TIMEOUTS[model] || MODEL_TIMEOUTS.default;
}
