import { Injectable, OnDestroy, inject } from '@angular/core';
import { BehaviorSubject, Subscription, interval } from 'rxjs';
import { CdnApiService } from './cdn-api.service';
import { CdnNetworkSnapshot } from '../models/cdn.models';

/**
 * Centralized polling service replacing frontend/src/hooks/useCdnData.js.
 * Polls the CDN snapshot every 3000ms and exposes reactive state to all routed pages.
 */
@Injectable({
  providedIn: 'root'
})
export class CdnDataService implements OnDestroy {
  private readonly api = inject(CdnApiService);

  private readonly dataSubject = new BehaviorSubject<CdnNetworkSnapshot | null>(null);
  private readonly loadingSubject = new BehaviorSubject<boolean>(true);
  private readonly errorSubject = new BehaviorSubject<string | null>(null);
  private readonly autoRefreshSubject = new BehaviorSubject<boolean>(true);

  readonly data$ = this.dataSubject.asObservable();
  readonly loading$ = this.loadingSubject.asObservable();
  readonly error$ = this.errorSubject.asObservable();
  readonly autoRefresh$ = this.autoRefreshSubject.asObservable();

  private pollSub: Subscription | null = null;
  private readonly intervalMs = 3000;

  constructor() {
    this.startPolling();
  }

  get data(): CdnNetworkSnapshot | null {
    return this.dataSubject.value;
  }

  get loading(): boolean {
    return this.loadingSubject.value;
  }

  get error(): string | null {
    return this.errorSubject.value;
  }

  get autoRefresh(): boolean {
    return this.autoRefreshSubject.value;
  }

  setAutoRefresh(enabled: boolean): void {
    this.autoRefreshSubject.next(enabled);
    if (enabled) {
      this.startPolling();
    } else {
      this.stopPolling();
    }
  }

  readonly refresh = async (): Promise<void> => {
    this.loadingSubject.next(true);
    try {
      const snapshot = await this.api.fetchFullNetworkSnapshot();
      this.dataSubject.next(snapshot);
      this.errorSubject.next(null);
    } catch (err: any) {
      this.errorSubject.next(err?.message || 'Failed to fetch CDN telemetry');
    } finally {
      this.loadingSubject.next(false);
    }
  };

  private startPolling(): void {
    this.stopPolling();
    void this.refresh();
    this.pollSub = interval(this.intervalMs).subscribe(() => {
      if (this.autoRefreshSubject.value) {
        void this.refresh();
      }
    });
  }

  private stopPolling(): void {
    if (this.pollSub) {
      this.pollSub.unsubscribe();
      this.pollSub = null;
    }
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }
}
