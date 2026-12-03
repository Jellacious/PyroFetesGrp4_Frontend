import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

export interface ApprovalAlert {
  pyrotechnicianId: number;
  pyrotechnicianName: string | null;
  licenseNumber: string | null;
  approvalId: number;
  obtainedDate: string;
  expirationDate: string;
  daysUntilExpiration: number;
  alertLevel: 'Expire' | '15jours' | '1mois' | '2mois' | '3mois' | string;
}

export interface CustomerReportingSummary {
  totalRevenue: number;
  customersCount: number;
  clientsCount: number;
  prospectsCount: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class DashboardComponent implements OnInit {
  private readonly http = inject(HttpClient);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly alerts = signal<ApprovalAlert[]>([]);
  protected readonly reporting = signal<CustomerReportingSummary | null>(null);
  protected readonly selectedLevel = signal<string>('all');

  protected readonly filteredAlerts = computed(() => {
    const level = this.selectedLevel();
    const list = this.alerts();
    if (level === 'all') {
      return list;
    }
    return list.filter((a) => a.alertLevel === level);
  });

  ngOnInit(): void {
    this.loadData();
  }

  protected loadData(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      alerts: this.http.get<ApprovalAlert[]>('/Api/Approvals/Alerts'),
      reporting: this.http.get<CustomerReportingSummary>('/Api/Customers/Reporting'),
    }).subscribe({
      next: ({ alerts, reporting }) => {
        this.alerts.set(alerts);
        this.reporting.set(reporting);
        this.loading.set(false);
      },
      error: () => {
        this.error.set(
          "Impossible de joindre l'API backend (http://localhost:5185). Vérifiez que le serveur Rider est démarré."
        );
        this.loading.set(false);
      },
    });
  }

  protected setLevel(level: string): void {
    this.selectedLevel.set(level);
  }

  protected formatAlertLevel(level: string): string {
    switch (level) {
      case 'Expire':
        return 'Expiré';
      case '15jours':
        return '15 jours';
      case '1mois':
        return '1 mois';
      case '2mois':
        return '2 mois';
      case '3mois':
        return '3 mois';
      default:
        return level;
    }
  }
}
