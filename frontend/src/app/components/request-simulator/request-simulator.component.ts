import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  FileText,
  Globe,
  HardDrive,
  Layers,
  LucideAngularModule,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  Sparkles,
  Zap
} from 'lucide-angular';
import { CdnApiService } from '../../services/cdn-api.service';
import { CdnSimulationResult, OriginFile } from '../../models/cdn.models';

interface SessionHistoryItem extends CdnSimulationResult {
  sequence: number;
  dispatchedAt: string;
}

@Component({
  selector: 'app-request-simulator',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './request-simulator.component.html'
})
export class RequestSimulatorComponent implements OnChanges {
  private readonly api = inject(CdnApiService);

  @Input() originFiles: OriginFile[] = [];
  @Output() actionSuccess = new EventEmitter<void>();

  readonly presetFiles = [
    'sample.txt',
    'data.json',
    'dataset.json',
    'banner.svg',
    'large-payload.json',
    'styles.css'
  ];

  readonly quickPresets = ['sample.txt', 'data.json', 'banner.svg', 'large-payload.json'];

  selectedFile = 'sample.txt';
  routingAlgorithm: 'ROUND_ROBIN' | 'LOWEST_LATENCY' = 'ROUND_ROBIN';

  loading = false;
  activeStep: string | null = null;
  lastResult: CdnSimulationResult | null = null;
  error: string | null = null;
  requestHistory: SessionHistoryItem[] = [];
  showPayload = false;
  cacheClearing = false;
  cacheClearNotice: string | null = null;

  readonly icons = {
    Zap,
    RefreshCw,
    RotateCcw,
    CheckCircle2,
    FileText,
    Cpu,
    Play,
    Sparkles,
    AlertCircle,
    Layers,
    Globe,
    Server,
    HardDrive,
    ChevronUp,
    ChevronDown,
    Clock
  };

  get availableFiles(): string[] {
    if (this.originFiles && this.originFiles.length > 0) {
      return this.originFiles.map(f => f.filename || f.name || '').filter(Boolean);
    }
    return this.presetFiles;
  }

  get speedupFactor(): string | null {
    if (!this.lastResult || this.lastResult.cacheStatus !== 'HIT') return null;
    const prevMiss = this.requestHistory.find(
      r => r.filename === this.lastResult!.filename && r.cacheStatus === 'MISS' && r.requestId !== this.lastResult!.requestId
    );
    if (prevMiss && prevMiss.latencyMs > 0 && this.lastResult.latencyMs > 0) {
      const factor = (prevMiss.latencyMs / this.lastResult.latencyMs).toFixed(1);
      return parseFloat(factor) > 1.0 ? factor : null;
    }
    return null;
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['originFiles'] && this.originFiles?.length > 0) {
      const names = this.availableFiles;
      if (names.length > 0 && !names.includes(this.selectedFile)) {
        this.selectedFile = names[0];
      }
    }
  }

  async sendSingleRequest(filename = this.selectedFile, algorithm = this.routingAlgorithm): Promise<CdnSimulationResult | void> {
    this.loading = true;
    this.error = null;
    this.activeStep = 'router';

    try {
      const result = await this.api.executeCdnRequest(filename, {
        strategy: algorithm
      });

      this.activeStep = 'done';
      this.lastResult = result;

      const item: SessionHistoryItem = {
        ...result,
        sequence: this.requestHistory.length + 1,
        dispatchedAt: new Date().toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      };
      this.requestHistory = [item, ...this.requestHistory].slice(0, 15);

      this.actionSuccess.emit();
      return result;
    } catch (err: any) {
      this.error = err?.message || 'Request failed to reach CDN router';
      this.activeStep = null;
    } finally {
      this.loading = false;
    }
  }

  async sendMultipleRequests(count = 3): Promise<void> {
    this.loading = true;
    this.error = null;

    try {
      for (let i = 0; i < count; i++) {
        await this.sendSingleRequest(this.selectedFile, this.routingAlgorithm);
        if (i < count - 1) {
          await new Promise(resolve => setTimeout(resolve, 350));
        }
      }
    } catch (err: any) {
      this.error = err?.message || 'Error executing multiple requests';
    } finally {
      this.loading = false;
    }
  }

  async handleClearAllCaches(): Promise<void> {
    this.cacheClearing = true;
    this.cacheClearNotice = null;
    try {
      await this.api.clearAllEdgeCaches();
      this.cacheClearNotice = 'All 4 edge server caches cleared. Next request will be a cold Cache MISS.';
      this.actionSuccess.emit();
      setTimeout(() => {
        this.cacheClearNotice = null;
      }, 4500);
    } catch (err: any) {
      this.error = `Failed to clear edge caches: ${err?.message}`;
    } finally {
      this.cacheClearing = false;
    }
  }
}
