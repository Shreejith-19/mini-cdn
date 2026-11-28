import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { Chart } from 'chart.js';
import {
  AlertCircle,
  Flame,
  LucideAngularModule,
  RefreshCw,
  ShieldCheck
} from 'lucide-angular';
import { CdnApiService } from '../../services/cdn-api.service';
import { CdnDataService } from '../../services/cdn-data.service';
import { BenchmarkComparison, BenchmarkScenario } from '../../models/cdn.models';
import { upsertChart } from '../../utils/chart.utils';

const DEFAULT_SCENARIOS: BenchmarkScenario[] = [
  {
    id: 'direct-origin',
    name: 'Direct Origin Request',
    subtitle: 'Bypassing CDN',
    description: 'Direct HTTP connection to Origin Storage Server (:8000). Every request reads disk without edge caching or routing.',
    url: 'http://localhost:8000/origin/content/sample.txt',
    simulatedLatencyMs: 0,
    averageLatencyMs: 46.2,
    p50LatencyMs: 42.0,
    p95LatencyMs: 78.5,
    p99LatencyMs: 95.0,
    requestsPerSecond: 215.4,
    totalBytesFormatted: '248.56 KB',
    totalRequests: 646,
    cacheStatus: 'NONE',
    originContacted: true,
    badgeColor: 'slate'
  },
  {
    id: 'cdn-cache-disabled',
    name: 'CDN (Cache Disabled)',
    subtitle: 'Routed via CDN, Cache Bypassed',
    description: 'Requests route through CDN Router (:9000) to Edge, but cache is disabled (?nocache=true). Forces full Origin fetch roundtrip.',
    url: 'http://localhost:9000/cdn/content/sample.txt?nocache=true',
    simulatedLatencyMs: 35,
    averageLatencyMs: 82.7,
    p50LatencyMs: 79.0,
    p95LatencyMs: 124.0,
    p99LatencyMs: 148.0,
    requestsPerSecond: 119.8,
    totalBytesFormatted: '139.88 KB',
    totalRequests: 359,
    cacheStatus: 'BYPASS',
    originContacted: true,
    badgeColor: 'amber'
  },
  {
    id: 'cdn-cache-enabled',
    name: 'CDN (Cache Enabled)',
    subtitle: 'Edge Cached via LRU RAM',
    description: 'Requests route through CDN Router (:9000) to Mumbai Edge (:8001). Served directly from in-memory LRU cache.',
    url: 'http://localhost:9000/cdn/content/sample.txt',
    simulatedLatencyMs: 35,
    averageLatencyMs: 9.4,
    p50LatencyMs: 8.0,
    p95LatencyMs: 16.5,
    p99LatencyMs: 24.0,
    requestsPerSecond: 1042.6,
    totalBytesFormatted: '1.19 MB',
    totalRequests: 3128,
    cacheStatus: 'HIT',
    originContacted: false,
    badgeColor: 'emerald'
  }
];

@Component({
  selector: 'app-performance',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  templateUrl: './performance.component.html'
})
export class PerformanceComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly cdnData = inject(CdnDataService);
  private readonly api = inject(CdnApiService);

  @ViewChild('latencyCanvas') latencyCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('throughputCanvas') throughputCanvas?: ElementRef<HTMLCanvasElement>;

  scenarios: BenchmarkScenario[] = DEFAULT_SCENARIOS;
  comparison: BenchmarkComparison = {
    speedupVsOrigin: '4.91x faster',
    speedupVsUncached: '8.8x faster',
    throughputMultiplier: '4.84x throughput',
    latencySavedPercent: '79.7%'
  };

  runningBenchmark = false;
  testDuration = 3;
  benchmarkError: string | null = null;
  lastRunTime: string | null = null;

  private latencyChart: Chart | null = null;
  private throughputChart: Chart | null = null;
  private sub: Subscription | null = null;

  readonly icons = {
    RefreshCw,
    Flame,
    ShieldCheck,
    AlertCircle
  };

  ngOnInit(): void {
    this.sub = this.cdnData.data$.subscribe(snapshot => {
      const benchmarks = snapshot?.metrics?.benchmarks;
      if (benchmarks?.scenarios) {
        this.scenarios = benchmarks.scenarios;
        if (benchmarks.comparison) this.comparison = benchmarks.comparison;
        if (benchmarks.timestamp) this.lastRunTime = new Date(benchmarks.timestamp).toLocaleTimeString();
        setTimeout(() => this.renderCharts(), 0);
      } else {
        void this.loadFallbackBenchmarks();
      }
    });
  }

  ngAfterViewInit(): void {
    this.renderCharts();
  }

  private async loadFallbackBenchmarks(): Promise<void> {
    try {
      const res = await this.api.fetchBenchmarkScenarios();
      if (res?.scenarios) {
        this.scenarios = res.scenarios;
        if (res.comparison) this.comparison = res.comparison;
        if (res.timestamp) this.lastRunTime = new Date(res.timestamp).toLocaleTimeString();
        setTimeout(() => this.renderCharts(), 0);
      }
    } catch {}
  }

  async handleRunAutocannon(): Promise<void> {
    this.runningBenchmark = true;
    this.benchmarkError = null;

    try {
      const result = await this.api.runAutocannonBenchmark({
        duration: this.testDuration,
        connections: 10,
        filename: 'sample.txt'
      });

      if (result?.scenarios) {
        this.scenarios = result.scenarios;
        if (result.comparison) this.comparison = result.comparison;
        this.lastRunTime = new Date().toLocaleTimeString();
        setTimeout(() => this.renderCharts(), 0);
      }
    } catch (err: any) {
      this.benchmarkError = `Autocannon benchmark error: ${err?.message}. Ensure backend origin and router servers are running.`;
    } finally {
      this.runningBenchmark = false;
    }
  }

  private renderCharts(): void {
    const labels = this.scenarios.map(s => s.name.replace(' Request', ''));

    if (this.latencyCanvas?.nativeElement) {
      this.latencyChart = upsertChart(this.latencyChart, this.latencyCanvas.nativeElement, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Average Latency',
              data: this.scenarios.map(s => s.averageLatencyMs),
              backgroundColor: '#2563eb',
              borderRadius: 4
            },
            {
              label: 'P50 (Median)',
              data: this.scenarios.map(s => s.p50LatencyMs),
              backgroundColor: '#10b981',
              borderRadius: 4
            },
            {
              label: 'P95 Latency',
              data: this.scenarios.map(s => s.p95LatencyMs),
              backgroundColor: '#f59e0b',
              borderRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
            tooltip: {
              backgroundColor: '#ffffff',
              titleColor: '#0f172a',
              bodyColor: '#334155',
              borderColor: '#e2e8f0',
              borderWidth: 1,
              callbacks: {
                label: ctxItem => `${ctxItem.dataset.label}: ${ctxItem.raw} ms`
              }
            }
          },
          scales: {
            x: { grid: { color: '#f1f5f9' }, ticks: { color: '#94a3b8', font: { size: 11 } } },
            y: {
              beginAtZero: true,
              grid: { color: '#f1f5f9' },
              ticks: { color: '#94a3b8', font: { size: 11 }, callback: v => `${v}ms` }
            }
          }
        }
      });
    }

    if (this.throughputCanvas?.nativeElement) {
      this.throughputChart = upsertChart(this.throughputChart, this.throughputCanvas.nativeElement, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Requests / Sec',
              data: this.scenarios.map(s => s.requestsPerSecond),
              backgroundColor: '#2563eb',
              borderRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 11 } } },
            tooltip: {
              backgroundColor: '#ffffff',
              titleColor: '#0f172a',
              bodyColor: '#334155',
              borderColor: '#e2e8f0',
              borderWidth: 1,
              callbacks: {
                label: ctxItem => `Throughput: ${Number(ctxItem.raw).toLocaleString()} req/sec`
              }
            }
          },
          scales: {
            x: { grid: { color: '#f1f5f9' }, ticks: { color: '#94a3b8', font: { size: 11 } } },
            y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { color: '#94a3b8', font: { size: 11 } } }
          }
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.latencyChart?.destroy();
    this.throughputChart?.destroy();
  }
}
