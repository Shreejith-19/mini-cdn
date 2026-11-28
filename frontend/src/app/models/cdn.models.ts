export interface OriginFile {
  filename: string;
  name?: string;
  size: number;
  sizeFormatted?: string;
  mimeType: string;
  lastModified?: string;
  url: string;
}

export interface OriginSnapshot {
  status: string;
  url: string;
  error?: string;
  stats: any;
  files: OriginFile[];
}

export interface RouterSnapshot {
  status: string;
  url: string;
  error?: string;
  strategy: string;
  edges: any[];
  decisions: any[];
}

export interface MetricsOverview {
  totalRequests: number;
  totalCacheHits: number;
  totalCacheMisses: number;
  cacheHitRatio: number;
  cacheHitRatioFormatted?: string;
  totalOriginRequests: number;
  totalBytesServed: number;
  totalBytesServedFormatted?: string;
  failedRequests?: number;
  averageResponseLatency?: number;
}

export interface BenchmarkScenario {
  id: string;
  name: string;
  subtitle?: string;
  description: string;
  url: string;
  simulatedLatencyMs: number;
  averageLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  requestsPerSecond: number;
  totalBytesFormatted: string;
  totalRequests: number;
  cacheStatus: string;
  originContacted: boolean;
  badgeColor?: string;
}

export interface BenchmarkComparison {
  speedupVsOrigin: string;
  speedupVsUncached: string;
  throughputMultiplier: string;
  latencySavedPercent: string;
}

export interface BenchmarkResponse {
  timestamp?: string;
  scenarios: BenchmarkScenario[];
  comparison?: BenchmarkComparison;
}

export interface CdnNetworkSnapshot {
  timestamp: string;
  origin: OriginSnapshot;
  router: RouterSnapshot;
  metrics: {
    overview: MetricsOverview | null;
    edges: any[];
    requests: any[];
    bandwidth: any;
    cache: any;
    benchmarks: BenchmarkResponse | null;
  };
  edges: Array<{
    port: number;
    status: string;
    stats: any;
  }>;
}

export interface CdnSimulationResult {
  success: boolean;
  status: number;
  statusCode: number;
  requestId: string;
  url: string;
  filename: string;
  selectedEdge: string;
  edgePort: string;
  simulatedLatency: string;
  actualDuration: string;
  clientDurationMs: number;
  latencyMs: number;
  strategy: string;
  cacheStatus: string;
  originContacted: string;
  contentType: string;
  etag: string;
  body: string;
}
