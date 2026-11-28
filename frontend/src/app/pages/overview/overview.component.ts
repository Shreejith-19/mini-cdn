import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Chart } from 'chart.js';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Globe,
  HardDrive,
  LucideAngularModule,
  RefreshCw,
  Zap
} from 'lucide-angular';
import { CdnDataService } from '../../services/cdn-data.service';
import { RequestSimulatorComponent } from '../../components/request-simulator/request-simulator.component';
import { CdnNetworkSnapshot, OriginFile } from '../../models/cdn.models';
import { formatBytes } from '../../utils/format.utils';
import { upsertChart } from '../../utils/chart.utils';

interface TimelinePoint {
  time: string;
  totalBytes: number;
  edgeCachedBytes: number;
  totalRequests: number;
  cacheHits: number;
  cacheMisses: number;
}

@Component({
  selector: 'app-overview',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule, RequestSimulatorComponent],
  templateUrl: './overview.component.html'
})
export class OverviewComponent implements OnInit, OnDestroy {
  readonly cdnData = inject(CdnDataService);

  @ViewChild('bandwidthCanvas') bandwidthCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('requestsCanvas') requestsCanvas?: ElementRef<HTMLCanvasElement>;

  data: CdnNetworkSnapshot | null = null;
  loading = true;
  error: string | null = null;

  timelineData: TimelinePoint[] = [];
  metricDeltas: {
    requestDelta: number;
    hitRateDelta: number;
    bytesDelta: number;
    originDelta: number;
  } | null = null;

  private prevSnapshot: {
    totalRequests: number;
    cacheHitRatio: number;
    totalBytesServed: number;
    totalOriginRequests: number;
  } | null = null;
  private lastRecordedSignature = '';

  private bandwidthChart: Chart | null = null;
  private requestsChart: Chart | null = null;
  private subs: Subscription[] = [];

  readonly defaultEdgeConfigs = [
    { id: 'mumbai', name: 'Mumbai Edge', location: 'Mumbai, India', port: 8001, simulatedLatencyMs: 35 },
    { id: 'singapore', name: 'Singapore Edge', location: 'Singapore', port: 8002, simulatedLatencyMs: 80 },
    { id: 'frankfurt', name: 'Frankfurt Edge', location: 'Frankfurt, Germany', port: 8003, simulatedLatencyMs: 150 },
    { id: 'newyork', name: 'New York Edge', location: 'New York, USA', port: 8004, simulatedLatencyMs: 180 }
  ];

  readonly icons = {
    RefreshCw,
    AlertCircle,
    Activity,
    ArrowUpRight,
    Zap,
    Globe,
    ArrowDownRight,
    HardDrive,
    ArrowRight,
    Clock,
    CheckCircle2
  };

  ngOnInit(): void {
    this.subs.push(
      this.cdnData.loading$.subscribe(val => (this.loading = val)),
      this.cdnData.error$.subscribe(val => (this.error = val)),
      this.cdnData.data$.subscribe(snapshot => {
        this.data = snapshot;
        if (snapshot?.metrics?.overview) {
          this.processOverviewUpdate(snapshot);
        }
      })
    );
  }

  get overview() {
    return this.data?.metrics?.overview || null;
  }

  get originFiles(): OriginFile[] {
    return this.data?.origin?.files || [];
  }

  get requestsList(): any[] {
    return (this.data?.metrics?.requests || []).slice(0, 7);
  }

  get edgeCards() {
    const metricsEdges = this.data?.metrics?.edges || [];
    const routerEdges = this.data?.router?.edges || [];

    return this.defaultEdgeConfigs.map(def => {
      const mEdge = metricsEdges.find(e => e.id === def.id || e.port === def.port) || {};
      const rEdge = routerEdges.find(e => e.id === def.id || e.port === def.port) || {};

      const isDisabled = Boolean(rEdge.disabled || mEdge.disabled);
      const isHealthy =
        !isDisabled &&
        (rEdge.status === 'HEALTHY' || rEdge.healthStatus === 'HEALTHY' || mEdge.healthStatus === 'HEALTHY');

      const requestsHandled = mEdge.requestsHandled || rEdge.totalRequests || 0;
      const hitRatio = mEdge.cacheHitRatioFormatted || rEdge.cacheHitRatio || '0.0%';
      const latency = rEdge.configuredLatency || `${def.simulatedLatencyMs} ms`;

      return {
        id: def.id,
        name: def.name,
        location: def.location,
        port: def.port,
        isHealthy,
        requestsHandled,
        hitRatio,
        latency
      };
    });
  }

  get showBandwidthEmpty(): boolean {
    return this.timelineData.length < 2 && (this.overview?.totalBytesServed || 0) === 0;
  }

  get showRequestsEmpty(): boolean {
    return this.timelineData.length < 2 && (this.overview?.totalRequests || 0) === 0;
  }

  formatBytesValue(bytes: number | undefined | null): string {
    return formatBytes(bytes);
  }

  formatCacheHitRate(): string {
    const ratio = this.overview?.cacheHitRatio;
    return ratio !== undefined ? `${Number(ratio).toFixed(1)}%` : '0.0%';
  }

  private processOverviewUpdate(snapshot: CdnNetworkSnapshot): void {
    const overview = snapshot.metrics.overview!;
    const bandwidthData = snapshot.metrics.bandwidth;
    const signature = `${overview.totalRequests}|${overview.totalBytesServed}|${overview.cacheHitRatio}|${bandwidthData?.bandwidthSavedBytes || 0}`;

    if (signature === this.lastRecordedSignature && this.timelineData.length > 0) {
      return;
    }
    this.lastRecordedSignature = signature;

    const nowLabel = new Date().toLocaleTimeString([], {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    const currentPoint: TimelinePoint = {
      time: nowLabel,
      totalBytes: overview.totalBytesServed || 0,
      edgeCachedBytes: bandwidthData?.bandwidthSavedBytes || 0,
      totalRequests: overview.totalRequests || 0,
      cacheHits: overview.totalCacheHits || 0,
      cacheMisses: overview.totalCacheMisses || 0
    };

    this.timelineData = [...this.timelineData, currentPoint].slice(-10);

    if (this.prevSnapshot) {
      this.metricDeltas = {
        requestDelta: (overview.totalRequests || 0) - this.prevSnapshot.totalRequests,
        hitRateDelta: parseFloat(((overview.cacheHitRatio || 0) - this.prevSnapshot.cacheHitRatio).toFixed(1)),
        bytesDelta: (overview.totalBytesServed || 0) - this.prevSnapshot.totalBytesServed,
        originDelta: (overview.totalOriginRequests || 0) - this.prevSnapshot.totalOriginRequests
      };
    }

    this.prevSnapshot = {
      totalRequests: overview.totalRequests || 0,
      cacheHitRatio: overview.cacheHitRatio || 0,
      totalBytesServed: overview.totalBytesServed || 0,
      totalOriginRequests: overview.totalOriginRequests || 0
    };

    setTimeout(() => this.renderCharts(), 0);
  }

  private renderCharts(): void {
    const labels = this.timelineData.map(d => d.time);

    if (!this.showBandwidthEmpty && this.bandwidthCanvas?.nativeElement) {
      const ctx = this.bandwidthCanvas.nativeElement.getContext('2d');
      const gradient = ctx ? ctx.createLinearGradient(0, 0, 0, 220) : undefined;
      if (gradient) {
        gradient.addColorStop(0, 'rgba(37, 99, 235, 0.2)');
        gradient.addColorStop(1, 'rgba(37, 99, 235, 0)');
      }

      this.bandwidthChart = upsertChart(this.bandwidthChart, this.bandwidthCanvas.nativeElement, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label: 'Total Bandwidth',
              data: this.timelineData.map(d => d.totalBytes),
              borderColor: '#2563eb',
              backgroundColor: gradient || 'rgba(37, 99, 235, 0.15)',
              borderWidth: 2,
              fill: true,
              tension: 0.35,
              pointRadius: 2
            },
            {
              label: 'Edge Cached Bandwidth',
              data: this.timelineData.map(d => d.edgeCachedBytes),
              borderColor: '#10b981',
              backgroundColor: 'rgba(236, 253, 245, 0.65)',
              borderWidth: 2,
              fill: true,
              tension: 0.35,
              pointRadius: 2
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
                label: ctxItem => `${ctxItem.dataset.label}: ${formatBytes(Number(ctxItem.raw))}`
              }
            }
          },
          scales: {
            x: { grid: { color: '#f1f5f9' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: {
              grid: { color: '#f1f5f9' },
              ticks: {
                color: '#94a3b8',
                font: { size: 10 },
                callback: value => formatBytes(Number(value))
              }
            }
          }
        }
      });
    }

    if (!this.showRequestsEmpty && this.requestsCanvas?.nativeElement) {
      this.requestsChart = upsertChart(this.requestsChart, this.requestsCanvas.nativeElement, {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              label: 'Cache Hits',
              data: this.timelineData.map(d => d.cacheHits),
              backgroundColor: '#2563eb',
              borderRadius: 4
            },
            {
              label: 'Cache Misses',
              data: this.timelineData.map(d => d.cacheMisses),
              backgroundColor: '#cbd5e1',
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
              borderWidth: 1
            }
          },
          scales: {
            x: { grid: { color: '#f1f5f9' }, ticks: { color: '#94a3b8', font: { size: 10 } } },
            y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { color: '#94a3b8', font: { size: 10 } } }
          }
        }
      });
    }
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
    this.bandwidthChart?.destroy();
    this.requestsChart?.destroy();
  }
}
