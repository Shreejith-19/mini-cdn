import { Injectable } from '@angular/core';
import {
  BenchmarkResponse,
  CdnNetworkSnapshot,
  CdnSimulationResult,
  OriginSnapshot,
  RouterSnapshot
} from '../models/cdn.models';

/**
 * Modular API client service for Mini CDN.
 * Mirrors frontend/src/services/api.js behavior 1-to-1.
 */
@Injectable({
  providedIn: 'root'
})
export class CdnApiService {
  readonly originUrl = 'http://localhost:8000';
  readonly routerUrl = 'http://localhost:9000';
  readonly edgePorts = [8001, 8002, 8003, 8004];

  async fetchOriginData(): Promise<OriginSnapshot> {
    try {
      const [statsRes, filesRes] = await Promise.all([
        fetch(`${this.originUrl}/origin/stats`, { signal: AbortSignal.timeout(2500) }),
        fetch(`${this.originUrl}/origin/files`, { signal: AbortSignal.timeout(2500) })
      ]);

      const stats = statsRes.ok ? await statsRes.json() : null;
      const files = filesRes.ok ? await filesRes.json() : { files: [] };

      return {
        status: stats ? 'HEALTHY' : 'UNREACHABLE',
        url: this.originUrl,
        stats,
        files: files.files || []
      };
    } catch (err: any) {
      return {
        status: 'UNREACHABLE',
        url: this.originUrl,
        error: err?.message || 'Origin unreachable',
        stats: null,
        files: []
      };
    }
  }

  async fetchRouterData(): Promise<RouterSnapshot> {
    try {
      const [configRes, edgesRes, decisionsRes] = await Promise.all([
        fetch(`${this.routerUrl}/cdn/config`, { signal: AbortSignal.timeout(2500) }),
        fetch(`${this.routerUrl}/cdn/edges`, { signal: AbortSignal.timeout(2500) }),
        fetch(`${this.routerUrl}/cdn/decisions`, { signal: AbortSignal.timeout(2500) })
      ]);

      const config = configRes.ok ? await configRes.json() : { strategy: 'ROUND_ROBIN' };
      const edges = edgesRes.ok ? await edgesRes.json() : [];
      const decisions = decisionsRes.ok ? await decisionsRes.json() : { decisions: [] };

      return {
        status: 'HEALTHY',
        url: this.routerUrl,
        strategy: config.strategy,
        edges,
        decisions: decisions.decisions || []
      };
    } catch (err: any) {
      return {
        status: 'UNREACHABLE',
        url: this.routerUrl,
        error: err?.message || 'Router unreachable',
        strategy: 'UNKNOWN',
        edges: [],
        decisions: []
      };
    }
  }

  async updateRouterStrategy(strategy: string): Promise<any> {
    const res = await fetch(`${this.routerUrl}/cdn/config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ strategy })
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to update routing strategy');
    }

    return await res.json();
  }

  async simulateEdgeFailure(edgeId: string): Promise<any> {
    const res = await fetch(`${this.routerUrl}/admin/edges/${edgeId}/failure`, {
      method: 'POST'
    });
    if (!res.ok) throw new Error(`Failed to simulate failure for edge ${edgeId}`);
    return await res.json();
  }

  async recoverEdge(edgeId: string): Promise<any> {
    const res = await fetch(`${this.routerUrl}/admin/edges/${edgeId}/recover`, {
      method: 'POST'
    });
    if (!res.ok) throw new Error(`Failed to recover edge ${edgeId}`);
    return await res.json();
  }

  async fetchEdgeStats(port: number): Promise<{ port: number; status: string; stats: any }> {
    try {
      const res = await fetch(`http://localhost:${port}/stats`, { signal: AbortSignal.timeout(2000) });
      if (!res.ok) return { port, status: 'UNHEALTHY', stats: null };
      const stats = await res.json();
      return { port, status: 'HEALTHY', stats };
    } catch {
      return { port, status: 'UNHEALTHY', stats: null };
    }
  }

  async fetchEdgeCache(port: number): Promise<{ port: number; count: number; objects: any[] }> {
    try {
      const res = await fetch(`http://localhost:${port}/cache`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return { port, count: 0, objects: [] };
      return await res.json();
    } catch {
      return { port, count: 0, objects: [] };
    }
  }

  async clearEdgeCache(port: number): Promise<any> {
    const res = await fetch(`http://localhost:${port}/cache`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`Failed to clear cache on port ${port}`);
    return await res.json();
  }

  async clearAllEdgeCaches(): Promise<any[]> {
    return await Promise.all(
      this.edgePorts.map(port => this.clearEdgeCache(port).catch(err => ({ port, error: err.message })))
    );
  }

  async executeCdnRequest(
    filename: string,
    options: { strategy?: string; requestId?: string } = {}
  ): Promise<CdnSimulationResult> {
    const start = performance.now();
    const queryParams = new URLSearchParams();
    if (options.strategy) {
      queryParams.set('strategy', options.strategy);
    }
    // Anti-browser-cache nonce so the browser never intercepts or replays simulation requests locally
    queryParams.set('_t', Date.now().toString());
    const queryString = `?${queryParams.toString()}`;
    const url = `${this.routerUrl}/cdn/content/${encodeURIComponent(filename)}${queryString}`;

    const headers: Record<string, string> = {};
    if (options.strategy) {
      headers['X-Routing-Strategy'] = options.strategy;
    }
    if (options.requestId) {
      headers['X-Request-Id'] = options.requestId;
    }

    const res = await fetch(url, {
      headers,
      cache: 'no-store'
    });
    const duration = Math.round(performance.now() - start);

    const requestId = res.headers.get('x-request-id') || options.requestId || `req-${Date.now()}`;
    const selectedEdge = res.headers.get('x-selected-edge') || 'Unknown';
    const simulatedLatency = res.headers.get('x-edge-simulated-latency') || '0ms';
    const actualDuration = res.headers.get('x-actual-request-duration') || `${duration}ms`;
    const strategy = res.headers.get('x-routing-strategy') || options.strategy || 'ROUND_ROBIN';
    const cacheStatus = res.headers.get('x-cache') || 'UNKNOWN';
    const originContacted = res.headers.get('x-origin-contacted') || (cacheStatus === 'MISS' ? 'Yes' : 'No');
    const contentType = res.headers.get('content-type') || 'text/plain';
    const etag = res.headers.get('etag') || 'N/A';
    const edgePort = res.headers.get('x-edge-port') || '';

    let body = '';
    if (contentType.includes('json') || contentType.includes('text') || contentType.includes('svg')) {
      body = await res.text();
    } else {
      body = `[Binary content: ${contentType}]`;
    }

    return {
      success: res.ok,
      status: res.status,
      statusCode: res.status,
      requestId,
      url,
      filename,
      selectedEdge,
      edgePort,
      simulatedLatency,
      actualDuration,
      clientDurationMs: duration,
      latencyMs: duration,
      strategy,
      cacheStatus,
      originContacted,
      contentType,
      etag,
      body
    };
  }

  async fetchMetricsOverview(): Promise<any> {
    try {
      const res = await fetch(`${this.routerUrl}/api/metrics/overview`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async fetchMetricsEdges(): Promise<any[]> {
    try {
      const res = await fetch(`${this.routerUrl}/api/metrics/edges`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : (data.edges || []);
    } catch {
      return [];
    }
  }

  async fetchMetricsRequests(limit = 50): Promise<any[]> {
    try {
      const res = await fetch(`${this.routerUrl}/api/metrics/requests?limit=${limit}`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : (data.requests || []);
    } catch {
      return [];
    }
  }

  async fetchMetricsBandwidth(): Promise<any> {
    try {
      const res = await fetch(`${this.routerUrl}/api/metrics/bandwidth`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async fetchMetricsCache(): Promise<any> {
    try {
      const res = await fetch(`${this.routerUrl}/api/metrics/cache`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async fetchBenchmarkScenarios(): Promise<BenchmarkResponse | null> {
    try {
      const res = await fetch(`${this.routerUrl}/api/metrics/benchmarks`, { signal: AbortSignal.timeout(3500) });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async runAutocannonBenchmark(options: { duration?: number; connections?: number; filename?: string } = {}): Promise<BenchmarkResponse> {
    const res = await fetch(`${this.routerUrl}/api/metrics/benchmarks/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options)
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Autocannon benchmark execution failed');
    }
    return await res.json();
  }

  async fetchFullNetworkSnapshot(): Promise<CdnNetworkSnapshot> {
    const [
      origin,
      router,
      metricsOverview,
      metricsEdges,
      metricsRequests,
      metricsBandwidth,
      metricsCache,
      benchmarks,
      ...edgeResults
    ] = await Promise.all([
      this.fetchOriginData(),
      this.fetchRouterData(),
      this.fetchMetricsOverview(),
      this.fetchMetricsEdges(),
      this.fetchMetricsRequests(30),
      this.fetchMetricsBandwidth(),
      this.fetchMetricsCache(),
      this.fetchBenchmarkScenarios(),
      ...this.edgePorts.map(p => this.fetchEdgeStats(p))
    ]);

    return {
      timestamp: new Date().toISOString(),
      origin,
      router,
      metrics: {
        overview: metricsOverview,
        edges: metricsEdges,
        requests: metricsRequests,
        bandwidth: metricsBandwidth,
        cache: metricsCache,
        benchmarks
      },
      edges: edgeResults
    };
  }
}
