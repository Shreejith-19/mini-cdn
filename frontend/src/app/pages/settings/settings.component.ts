import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Database,
  LucideAngularModule,
  RefreshCw,
  Save,
  Server
} from 'lucide-angular';
import { CdnApiService } from '../../services/cdn-api.service';
import { CdnDataService } from '../../services/cdn-data.service';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './settings.component.html'
})
export class SettingsComponent implements OnInit, OnDestroy {
  private readonly cdnData = inject(CdnDataService);
  private readonly api = inject(CdnApiService);

  strategy = 'ROUND_ROBIN';
  cacheTtl = 60;
  cacheCapacity = 100;
  saving = false;
  savedNotice = false;
  errorMessage: string | null = null;

  private sub: Subscription | null = null;
  private initializedFromBackend = false;

  readonly icons = {
    CheckCircle2,
    AlertTriangle,
    Compass,
    Database,
    Server,
    RefreshCw,
    Save
  };

  ngOnInit(): void {
    this.sub = this.cdnData.data$.subscribe(snapshot => {
      const remoteStrategy = snapshot?.router?.strategy;
      if (remoteStrategy && remoteStrategy !== 'UNKNOWN' && !this.initializedFromBackend) {
        this.strategy = remoteStrategy;
        this.initializedFromBackend = true;
      }
    });
  }

  async handleSave(): Promise<void> {
    this.saving = true;
    this.errorMessage = null;
    try {
      await this.api.updateRouterStrategy(this.strategy);
      await this.cdnData.refresh();
      this.savedNotice = true;
      setTimeout(() => {
        this.savedNotice = false;
      }, 3000);
    } catch (err: any) {
      this.errorMessage = err?.message || 'Failed to update routing strategy';
    } finally {
      this.saving = false;
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}
