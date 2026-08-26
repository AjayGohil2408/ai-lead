export interface AIMetrics {
  modelUsed: string;
  promptVersion: string;
  latency: number; // milliseconds
  cached: boolean;
  websiteFetchTime?: number; // milliseconds
  websiteLive?: boolean;
  error?: string;
}

export function logAIMetrics(metrics: AIMetrics) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    ...metrics,
  };

  console.log("[AI_METRICS]", JSON.stringify(logEntry));

  // In production, you'd send this to a logging service like:
  // - Datadog, New Relic, CloudWatch
  // - Or a custom analytics endpoint
  // For now, we'll just log to console
}
