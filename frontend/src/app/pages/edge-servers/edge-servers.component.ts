import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Database,
  ExternalLink,
  HardDrive,
  LucideAngularModule,
  RefreshCw,
  Server,
  Trash2,
  X
} from 'lucide-angular';
import { CdnApiService } from '../../services/cdn-api.service';
import { CdnDataService } from '../../services/cdn-data.service';
import { CdnNetworkSnapshot } from '../../models/cdn.models';
import { formatBytes } from '../../utils/format.utils';

interface EdgeViewModel {
  id: string;
  name: string;
  city: string;
  country: string;
  location: string;
  port: number;
  simulatedLatencyMs: number;
  disabled: boolean;
  statusLabel: string;
  statusColor: 'green' | 'yellow' | 'red';
  totalRequests: number;
  cacheHits: number;
  cacheMisses: number;
  hitRatio: string;
  bytesServed: string;
  cachedObjectsCount: number;
  uptime: number;
}

@Component({
  selector: 'app-edge-servers',
  standalone: true,
  imports: [CommonModule, LucideAngularModule],
  templateUrl: './edge-servers.component.html'
})
export class EdgeServersComponent implements OnInit, OnDestroy {
  readonly cdnData = inject(CdnDataService);
  private readonly api = inject(CdnApiService);

  data: CdnNetworkSnapshot | null = null;
  actionLoading: Record<string | number, boolean> = {};
  selectedEdge: EdgeViewModel | null = null;
  edgeDetails: { stats: any; cacheObjects: any[]; loading: boolean } = {
    stats: null,
    cacheObjects: [],
    loading: false
  };

  private sub: Subscription | null = null;

  readonly defaultEdgeConfigs = [
    { id: 'mumbai', name: 'Mumbai Edge', city: 'Mumbai', country: 'India', location: 'Mumbai, India', port: 8001, simulatedLatencyMs: 35 },
    { id: 'singapore', name: 'Singapore Edge', city: 'Singapore', country: 'Singapore', location: 'Singapore', port: 8002, simulatedLatencyMs: 80 },
    { id: 'frankfurt', name: 'Frankfurt Edge', city: 'Frankfurt', country: 'Germany', location: 'Frankfurt, Germany', port: 8003, simulatedLatencyMs: 150 },
    { id: 'newyork', name: 'New York Edge', city: 'New York', country: 'United States', location: 'New York, USA', port: 8004, simulatedLatencyMs: 180 }
  ];

  readonly icons = {
    Server,
    HardDrive,
    ArrowRight,
    Trash2,
    RefreshCw,
    AlertTriangle,
    X,
    Database,
    Clock,
    ExternalLink
  };

  ngOnInit(): void {
    this.sub = this.cdnData.data$.subscribe(snapshot => {
      this.data = snapshot;
    });
  }

  get edges(): EdgeViewModel[] {
    const routerEdges = this.data?.router?.edges || [];
    const metricsEdges = this.data?.metrics?.edges || [];
    const edgeProbeStats = this.data?.edges || [];

    return this.defaultEdgeConfigs.map(def => {
      const rEdge = routerEdges.find(e => e.id === def.id || e.port === def.port) || {};
      const mEdge = metricsEdges.find(e => e.id === def.id || e.port === def.port) || {};
      const pEdge = edgeProbeStats.find(e => e.port === def.port)?.stats || {};

      const isDisabled = Boolean(rEdge.disabled || mEdge.disabled);
      const hasFailures = rEdge.consecutiveFailures > 0 && !isDisabled;

      let statusLabel = 'Healthy';
      let statusColor: 'green' | 'yellow' | 'red' = 'green';

      if (isDisabled || rEdge.status === 'UNHEALTHY' || rEdge.healthStatus === 'UNHEALTHY') {
        statusLabel = 'Offline';
        statusColor = 'red';
      } else if (hasFailures || rEdge.status === 'DEGRADED') {
        statusLabel = 'Degraded';
        statusColor = 'yellow';
      }

      const totalRequests = mEdge.requestsHandled || rEdge.totalRequests || pEdge.totalRequests || 0;
      const cacheHits = mEdge.cacheHits || pEdge.cacheHits || 0;
      const cacheMisses = mEdge.cacheMisses || pEdge.cacheMisses || 0;
      const hitRatio =
        mEdge.cacheHitRatioFormatted ||
        rEdge.cacheHitRatio ||
        (totalRequests > 0 ? `${((cacheHits / totalRequests) * 100).toFixed(1)}%` : '0.0%');
      const bytesServed = mEdge.bytesServedFormatted || pEdge.bytesServedFormatted || formatBytes(pEdge.bytesServed || 0);
      const cachedObjectsCount = pEdge.cachedObjectCount ?? (cacheHits > 0 ? Math.min(100, cacheHits) : 0);

      return {
        id: def.id,
        name: def.name,
        city: def.city,
        country: def.country,
        location: def.location,
        port: def.port,
        simulatedLatencyMs: rEdge.simulatedLatencyMs || def.simulatedLatencyMs,
        disabled: isDisabled,
        statusLabel,
        statusColor,
        totalRequests,
        cacheHits,
        cacheMisses,
        hitRatio,
        bytesServed,
        cachedObjectsCount,
        uptime: pEdge.uptime || 0
      };
    });
  }

  get matchedRequests(): any[] {
    if (!this.selectedEdge) return [];
    const target = this.selectedEdge;
    return (this.data?.metrics?.requests || [])
      .filter(
        r =>
          r.selectedEdge?.toLowerCase().includes(target.id) ||
          r.selectedEdge?.toLowerCase().includes(target.name.toLowerCase())
      )
      .slice(0, 10);
  }

  async openDetails(edge: EdgeViewModel): Promise<void> {
    this.selectedEdge = edge;
    const requestedPort = edge.port;
    this.edgeDetails = { stats: null, cacheObjects: [], loading: true };

    try {
      const [statsResult, cacheResult] = await Promise.all([
        this.api.fetchEdgeStats(edge.port).catch(() => ({ stats: null })),
        this.api.fetchEdgeCache(edge.port).catch(() => ({ objects: [] }))
      ]);

      if (this.selectedEdge?.port === requestedPort) {
        this.edgeDetails = {
          stats: statsResult.stats,
          cacheObjects: cacheResult.objects || [],
          loading: false
        };
      }
    } catch {
      if (this.selectedEdge?.port === requestedPort) {
        this.edgeDetails = { stats: null, cacheObjects: [], loading: false };
      }
    }
  }

  closeDetails(): void {
    this.selectedEdge = null;
  }

  async handleSimulateFailure(edgeId: string): Promise<void> {
    this.actionLoading = { ...this.actionLoading, [edgeId]: true };
    try {
      await this.api.simulateEdgeFailure(edgeId);
      await this.cdnData.refresh();
      if (this.selectedEdge?.id === edgeId) {
        this.selectedEdge = {
          ...this.selectedEdge,
          disabled: true,
          statusLabel: 'Offline',
          statusColor: 'red'
        };
      }
    } catch (err: any) {
      alert(`Simulation failed: ${err?.message}`);
    } finally {
      this.actionLoading = { ...this.actionLoading, [edgeId]: false };
    }
  }

  async handleRecoverServer(edgeId: string): Promise<void> {
    this.actionLoading = { ...this.actionLoading, [edgeId]: true };
    try {
      await this.api.recoverEdge(edgeId);
      await this.cdnData.refresh();
      if (this.selectedEdge?.id === edgeId) {
        this.selectedEdge = {
          ...this.selectedEdge,
          disabled: false,
          statusLabel: 'Healthy',
          statusColor: 'green'
        };
      }
    } catch (err: any) {
      alert(`Recovery failed: ${err?.message}`);
    } finally {
      this.actionLoading = { ...this.actionLoading, [edgeId]: false };
    }
  }

  async handleClearCache(port: number, name: string): Promise<void> {
    if (!confirm(`Clear in-memory LRU cache on ${name} (Port :${port})?`)) return;
    this.actionLoading = { ...this.actionLoading, [port]: true };
    try {
      await this.api.clearEdgeCache(port);
      await this.cdnData.refresh();
      this.edgeDetails = {
        ...this.edgeDetails,
        stats: this.edgeDetails.stats ? { ...this.edgeDetails.stats, cachedObjectCount: 0 } : null,
        cacheObjects: []
      };
    } catch (err: any) {
      alert(`Clear cache failed: ${err?.message}`);
    } finally {
      this.actionLoading = { ...this.actionLoading, [port]: false };
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}
