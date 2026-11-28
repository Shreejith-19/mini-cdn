import { Routes } from '@angular/router';
import { RootLayoutComponent } from './layouts/root-layout/root-layout.component';
import { OverviewComponent } from './pages/overview/overview.component';
import { RequestsComponent } from './pages/requests/requests.component';
import { EdgeServersComponent } from './pages/edge-servers/edge-servers.component';
import { CacheAnalyticsComponent } from './pages/cache-analytics/cache-analytics.component';
import { PerformanceComponent } from './pages/performance/performance.component';
import { SettingsComponent } from './pages/settings/settings.component';

export const routes: Routes = [
  {
    path: '',
    component: RootLayoutComponent,
    children: [
      { path: '', component: OverviewComponent },
      { path: 'overview', redirectTo: '', pathMatch: 'full' },
      { path: 'requests', component: RequestsComponent },
      { path: 'edges', component: EdgeServersComponent },
      { path: 'cache', component: CacheAnalyticsComponent },
      { path: 'performance', component: PerformanceComponent },
      { path: 'settings', component: SettingsComponent },
      { path: '**', redirectTo: '' }
    ]
  }
];
