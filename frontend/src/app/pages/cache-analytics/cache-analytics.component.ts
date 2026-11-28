import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { Chart } from 'chart.js';
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  HardDrive,
  LucideAngularModule,
  Server,
  Trash2,
  X,
  Zap
} from 'lucide-angular';
import { CdnApiService } from '../../services/cdn-api.service';
import { CdnDataService } from '../../services/cdn-data.service';
import { CdnNetworkSnapshot, OriginFile } from '../../models/cdn.models';
import { upsertChart } from '../../utils/chart.utils';

@Component({
  selector: 'app-cache-analytics',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  templateUrl: './cache-analytics.component.html'
})
export class CacheAnalyticsComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly cdnData = inject(CdnDataService);
  private readonly api = inject(CdnApiService);

  @ViewChild('pieCanvas') pieCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('edgeBarCanvas') edgeBarCanvas?: ElementRef<HTMLCanvasElement>;

  data: CdnNetworkSnapshot | null = null;
  purging = false;
  showConfirmModal = false;
  edgeToPurge: number | null = null;
  purgeNotice: string | null = null;

  private pieChart: Chart | null = null;
  private edgeBarChart: Chart | null = null;
  private sub: Subscription | null = null;

  readonly defaultEdgeNodes = [
    { id: 'mumbai', name: 'Mumbai Edge', city: 'Mumbai', port: 8001, region: 'Asia-South' },
    { id: 'singapore', name: 'Singapore Edge', city: 'Singapore', port: 8002, region: 'Asia-Southeast' },
    { id: 'frankfurt', name: 'Frankfurt Edge', city: 'Frankfurt', port: 8003, region: 'Europe-Central' },
    { id: 'newyork', name: 'New York Edge', city: 'New York', port: 8004, region: 'US-East' }
  ];

  readonly icons = {
    Trash2,
    CheckCircle2,
    X,
    Zap,
    AlertTriangle,
    HardDrive,
    Server,
    AlertOctagon
  };

  ngOnInit(): void {
    this.sub = this.cdnData.data$.subscribe(snapshot => {
      this.data = snapshot;
      setTimeout(() => this.renderCharts(), 0);
    });
  }

  ngAfterViewInit(): void {
    this.renderCharts();
  }

  get overview() {
    return this.data?.metrics?.overview || null;
  }

  get overallHitRatioNum(): number {
    return this.overview?.cacheHitRatio !== undefined ? Number(this.overview.cacheHitRatio) : 0;
  }

  get overallHitRatio(): string {
    return this.overview?.cacheHitRatio !== undefined ? `${Number(this.overview.cacheHitRatio).toFixed(1)}%` : '0.0%';
  }

  get totalHits(): number {
    return this.overview?.totalCacheHits ?? 0;
  }

  get totalMisses(): number {
    return this.overview?.totalCacheMisses ?? 0;
  }

  get originRequests(): number {
    return this.overview?.totalOriginRequests ?? 0;
  }

  get bandwidthSaved(): string {
    return this.data?.metrics?.bandwidth?.bandwidthSavedFormatted || '0 B';
  }

  get originFiles(): OriginFile[] {
    return this.data?.origin?.files || [];
  }

  get perEdgeData() {
    const metricsEdges = this.data?.metrics?.edges || [];
    return this.defaultEdgeNodes.map(node => {
      const found = metricsEdges.find(
        e =>
          e.id?.toLowerCase().includes(node.id) ||
          e.name?.toLowerCase().includes(node.city.toLowerCase()) ||
          e.port === node.port
      );
      const edgeServerData = this.data?.edges?.find(e => e.port === node.port);
      const cachedCount = edgeServerData?.stats?.cacheObjectCount || edgeServerData?.stats?.cachedObjectCount || 0;

      const hits = found?.cacheHits || 0;
      const misses = found?.cacheMisses || 0;
      const total = found?.totalRequests || hits + misses || 0;
      const ratio = total > 0 ? parseFloat(((hits / total) * 100).toFixed(1)) : 0;

      return {
        ...node,
        totalRequests: total,
        hits,
        misses,
        hitRatio: ratio,
        cachedCount,
        bytesServed: found?.bytesServedFormatted || '0 B',
        status: found?.healthStatus || 'HEALTHY'
      };
    });
  }

  triggerPurgeAllConfirmation(): void {
    this.edgeToPurge = null;
    this.showConfirmModal = true;
  }

  triggerSinglePurgeConfirmation(port: number): void {
    this.edgeToPurge = port;
    this.showConfirmModal = true;
  }

  async handleConfirmPurge(): Promise<void> {
    this.showConfirmModal = false;
    this.purging = true;
    this.purgeNotice = null;

    try {
      if (this.edgeToPurge) {
        await this.api.clearEdgeCache(this.edgeToPurge);
        this.purgeNotice = `Cache successfully purged on Port :${this.edgeToPurge}.`;
      } else {
        await this.api.clearAllEdgeCaches();
        this.purgeNotice =
          'Successfully purged in-memory LRU caches across all 4 Edge Servers (Mumbai, Singapore, Frankfurt, New York).';
      }

      await this.cdnData.refresh();
      setTimeout(() => {
        this.purgeNotice = null;
      }, 5000);
    } catch (err: any) {
      alert(`Purge failed: ${err?.message}`);
    } finally {
      this.purging = false;
      this.edgeToPurge = null;
    }
  }

  private renderCharts(): void {
    const hasTraffic = this.totalHits + this.totalMisses > 0;
    const pieValues = hasTraffic ? [this.totalHits, this.totalMisses] : [85, 15];

    if (this.pieCanvas?.nativeElement) {
      this.pieChart = upsertChart(this.pieChart, this.pieCanvas.nativeElement, {
        type: 'doughnut',
        data: {
          labels: ['Cache Hits (RAM)', 'Cache Misses (Origin Fetches)'],
          datasets: [
            {
              data: pieValues,
              backgroundColor: ['#10b981', '#f59e0b'],
              borderWidth: 2,
              borderColor: '#ffffff',
              hoverOffset: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '65%',
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#ffffff',
              titleColor: '#0f172a',
              bodyColor: '#334155',
              borderColor: '#e2e8f0',
              borderWidth: 1,
              callbacks: {
                label: ctxItem => `${Number(ctxItem.raw).toLocaleString()} Requests`
              }
            }
          }
        }
      });
    }

    if (this.edgeBarCanvas?.nativeElement) {
      const edges = this.perEdgeData;
      this.edgeBarChart = upsertChart(this.edgeBarChart, this.edgeBarCanvas.nativeElement, {
        type: 'bar',
        data: {
          labels: edges.map(e => e.city),
          datasets: [
            {
              label: 'Cache Hits',
              data: edges.map(e => e.hits),
              backgroundColor: '#10b981',
              borderRadius: 4
            },
            {
              label: 'Cache Misses',
              data: edges.map(e => e.misses),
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
              borderWidth: 1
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
    this.pieChart?.destroy();
    this.edgeBarChart?.destroy();
  }
}
