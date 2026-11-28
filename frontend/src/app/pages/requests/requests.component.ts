import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  LucideAngularModule,
  RefreshCw,
  Search
} from 'lucide-angular';
import { CdnDataService } from '../../services/cdn-data.service';
import { RequestSimulatorComponent } from '../../components/request-simulator/request-simulator.component';
import { CdnNetworkSnapshot, OriginFile } from '../../models/cdn.models';

@Component({
  selector: 'app-requests',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, RequestSimulatorComponent],
  templateUrl: './requests.component.html'
})
export class RequestsComponent implements OnInit, OnDestroy {
  readonly cdnData = inject(CdnDataService);

  data: CdnNetworkSnapshot | null = null;
  searchTerm = '';
  edgeFilter = 'ALL';
  cacheFilter = 'ALL';

  private sub: Subscription | null = null;

  readonly defaultRequests = [
    { id: 'req-17309102-01', time: '22:31:02', file: 'banner.svg', edge: 'Mumbai Edge', port: 8001, cache: 'HIT', latency: 12, status: 200, size: '3.6 KB' },
    { id: 'req-17309102-02', time: '22:30:58', file: 'data.json', edge: 'Singapore Edge', port: 8002, cache: 'HIT', latency: 18, status: 200, size: '191 B' },
    { id: 'req-17309102-03', time: '22:30:51', file: 'large-payload.json', edge: 'Frankfurt Edge', port: 8003, cache: 'MISS', latency: 154, status: 200, size: '2.1 KB' },
    { id: 'req-17309102-04', time: '22:30:45', file: 'sample.txt', edge: 'New York Edge', port: 8004, cache: 'HIT', latency: 24, status: 200, size: '190 B' },
    { id: 'req-17309102-05', time: '22:30:38', file: 'styles.css', edge: 'Mumbai Edge', port: 8001, cache: 'HIT', latency: 9, status: 304, size: '0 B' },
    { id: 'req-17309102-06', time: '22:30:30', file: 'dataset.json', edge: 'Singapore Edge', port: 8002, cache: 'MISS', latency: 88, status: 200, size: '897 B' },
    { id: 'req-17309102-07', time: '22:30:22', file: 'welcome.txt', edge: 'Frankfurt Edge', port: 8003, cache: 'HIT', latency: 16, status: 200, size: '775 B' },
    { id: 'req-17309102-08', time: '22:30:15', file: 'script.js', edge: 'New York Edge', port: 8004, cache: 'HIT', latency: 21, status: 200, size: '233 B' },
    { id: 'req-17309102-09', time: '22:30:04', file: 'sample.html', edge: 'Mumbai Edge', port: 8001, cache: 'HIT', latency: 10, status: 200, size: '603 B' },
    { id: 'req-17309102-10', time: '22:29:55', file: 'missing-asset.png', edge: 'Singapore Edge', port: 8002, cache: 'MISS', latency: 85, status: 404, size: '142 B' }
  ];

  readonly icons = {
    RefreshCw,
    Search,
    Clock,
    CheckCircle2,
    AlertCircle
  };

  ngOnInit(): void {
    this.sub = this.cdnData.data$.subscribe(snapshot => {
      this.data = snapshot;
    });
  }

  get originFiles(): OriginFile[] {
    return this.data?.origin?.files || [];
  }

  get rawList() {
    const liveRequests = this.data?.metrics?.requests;
    if (liveRequests && liveRequests.length > 0) {
      return liveRequests.map(r => ({
        id: r.requestId || r.id,
        time: r.timestamp ? new Date(r.timestamp).toLocaleTimeString() : 'now',
        file: r.requestedFilename || r.filename,
        edge: r.selectedEdge || 'None',
        cache: r.cacheStatus || 'UNKNOWN',
        latency: r.responseLatency ?? r.latencyMs ?? 0,
        status: r.httpStatusCode || r.statusCode || 200,
        size: r.bytes ? `${r.bytes} B` : '--'
      }));
    }
    return this.defaultRequests;
  }

  get filteredRequests() {
    const search = this.searchTerm.toLowerCase();
    return this.rawList.filter(req => {
      const file = req.file || '';
      const id = req.id || '';
      const matchesSearch = file.toLowerCase().includes(search) || id.toLowerCase().includes(search);
      const matchesEdge = this.edgeFilter === 'ALL' || req.edge.toLowerCase().includes(this.edgeFilter.toLowerCase());
      const matchesCache = this.cacheFilter === 'ALL' || req.cache === this.cacheFilter;
      return matchesSearch && matchesEdge && matchesCache;
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}
