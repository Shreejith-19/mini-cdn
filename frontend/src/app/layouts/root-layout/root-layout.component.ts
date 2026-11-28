import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import {
  Activity,
  ArrowLeftRight,
  BarChart2,
  Calendar,
  ChevronDown,
  Database,
  LayoutDashboard,
  LucideAngularModule,
  Menu,
  RefreshCw,
  Server,
  Settings,
  X,
  Zap
} from 'lucide-angular';
import { CdnDataService } from '../../services/cdn-data.service';

interface NavItem {
  name: string;
  path: string;
  icon: any;
  exact: boolean;
}

@Component({
  selector: 'app-root-layout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterOutlet, RouterLink, RouterLinkActive, LucideAngularModule],
  templateUrl: './root-layout.component.html'
})
export class RootLayoutComponent implements OnInit, OnDestroy {
  readonly cdnData = inject(CdnDataService);
  private readonly router = inject(Router);

  mobileMenuOpen = false;
  dateRange = '24h';
  currentUrl = '/';
  loading = true;

  readonly icons = {
    Zap,
    X,
    Menu,
    Calendar,
    ChevronDown,
    RefreshCw,
    Activity
  };

  readonly navItems: NavItem[] = [
    { name: 'Overview', path: '/', icon: LayoutDashboard, exact: true },
    { name: 'Requests', path: '/requests', icon: ArrowLeftRight, exact: false },
    { name: 'Edge Servers', path: '/edges', icon: Server, exact: false },
    { name: 'Cache Analytics', path: '/cache', icon: Database, exact: false },
    { name: 'Performance', path: '/performance', icon: BarChart2, exact: false },
    { name: 'Settings', path: '/settings', icon: Settings, exact: false }
  ];

  private subs: Subscription[] = [];

  ngOnInit(): void {
    this.currentUrl = this.router.url;
    this.subs.push(
      this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe((e: any) => {
        this.currentUrl = e.urlAfterRedirects || e.url;
      }),
      this.cdnData.loading$.subscribe(val => {
        this.loading = val;
      })
    );
  }

  getPageTitle(): string {
    const cleanPath = this.currentUrl.split('?')[0];
    const current = this.navItems.find(item => {
      if (item.path === '/') return cleanPath === '/' || cleanPath === '';
      return cleanPath.startsWith(item.path);
    });
    return current ? current.name : 'Dashboard';
  }

  onRefresh(): void {
    void this.cdnData.refresh();
  }

  ngOnDestroy(): void {
    this.subs.forEach(s => s.unsubscribe());
  }
}
