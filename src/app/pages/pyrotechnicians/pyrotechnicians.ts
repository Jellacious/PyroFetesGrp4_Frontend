import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin, of, switchMap } from 'rxjs';

export interface ApprovalDto {
  id: number;
  pyrotechnicianId: number;
  pyrotechnicianName: string | null;
  obtainedDate: string | null;
  filePathCertification: string | null;
}

export interface PyrotechnicianDto {
  id: number;
  name: string | null;
  licenseNumber: string | null;
  approvals: ApprovalDto[];
}

export interface ApprovalAlertDto {
  pyrotechnicianId: number;
  pyrotechnicianName: string | null;
  licenseNumber: string | null;
  approvalId: number;
  obtainedDate: string | null;
  expirationDate: string | null;
  daysUntilExpiration: number;
  alertLevel: string | null;
}

@Component({
  selector: 'app-pyrotechnicians',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './pyrotechnicians.html',
  styleUrl: './pyrotechnicians.css',
})
export class PyrotechniciansComponent implements OnInit {
  private readonly http = inject(HttpClient);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly pyrotechnicians = signal<PyrotechnicianDto[]>([]);
  protected readonly alerts = signal<ApprovalAlertDto[]>([]);
  protected readonly alertsMap = signal<Map<number, ApprovalAlertDto>>(new Map());
  protected readonly statusFilter = signal<string>('all');

  protected searchTerm = '';
  protected showForm = false;
  protected newName = '';
  protected newLicense = '';
  protected newObtainedDate = '';

  protected readonly filteredPyrotechnicians = computed(() => {
    const filter = this.statusFilter();
    const list = this.pyrotechnicians();
    if (filter === 'all') return list;

    return list.filter((p) => {
      const code = this.getStatusCode(p);
      if (filter === 'alert') {
        return ['3mois', '2mois', '1mois', '15jours', 'Expire'].includes(code);
      }
      return code === filter;
    });
  });

  ngOnInit(): void {
    this.loadData();
  }

  protected loadData(): void {
    this.error.set(null);

    let params = new HttpParams();
    if (this.searchTerm.trim()) {
      params = params.set('search', this.searchTerm.trim());
    }

    forkJoin({
      pyros: this.http.get<PyrotechnicianDto[]>('/Api/Pyrotechnicians', { params }),
      alerts: this.http.get<ApprovalAlertDto[]>('/Api/Approvals/Alerts'),
    }).subscribe({
      next: ({ pyros, alerts }) => {
        const map = new Map<number, ApprovalAlertDto>();
        for (const a of alerts) {
          map.set(a.pyrotechnicianId, a);
        }
        this.alerts.set(alerts);
        this.alertsMap.set(map);
        this.pyrotechnicians.set(pyros);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger la liste des artificiers.');
        this.loading.set(false);
      },
    });
  }

  protected resetSearch(): void {
    this.searchTerm = '';
    this.statusFilter.set('all');
    this.loadData();
  }

  protected createPyrotechnician(): void {
    if (!this.newName.trim()) return;
    const obtainedDate = this.newObtainedDate;

    this.http
      .post<PyrotechnicianDto>('/Api/Pyrotechnicians', {
        name: this.newName.trim(),
        licenseNumber: this.newLicense.trim() || null,
      })
      .pipe(
        switchMap((created) => {
          if (obtainedDate) {
            return this.http.post('/Api/Approvals', {
              pyrotechnicianId: created.id,
              obtainedDate: new Date(obtainedDate).toISOString(),
              filePathCertification: null,
            });
          }
          return of(created);
        })
      )
      .subscribe({
        next: () => {
          this.newName = '';
          this.newLicense = '';
          this.newObtainedDate = '';
          this.showForm = false;
          this.loadData();
        },
        error: () => this.error.set("Erreur lors de la création de l'artificier."),
      });
  }

  protected deletePyrotechnician(pyro: PyrotechnicianDto): void {
    if (!confirm(`Supprimer l'artificier « ${pyro.name || '#' + pyro.id} » ?`)) {
      return;
    }
    this.http.delete(`/Api/Pyrotechnicians/${pyro.id}`).subscribe({
      next: () => this.loadData(),
      error: () => this.error.set("Erreur lors de la suppression de l'artificier."),
    });
  }

  protected getLatestExpirationDate(pyro: PyrotechnicianDto): Date | null {
    const latest = pyro.approvals?.find((a) => !!a.obtainedDate);
    if (!latest?.obtainedDate) return null;
    const d = new Date(latest.obtainedDate);
    d.setFullYear(d.getFullYear() + 5);
    return d;
  }

  protected getStatusCode(pyro: PyrotechnicianDto): string {
    const alert = this.alertsMap().get(pyro.id);
    if (alert?.alertLevel) return alert.alertLevel;
    if (!pyro.approvals?.length || !pyro.approvals.some((a) => !!a.obtainedDate)) {
      return 'none';
    }
    return 'valid';
  }

  protected getStatusLabel(pyro: PyrotechnicianDto): string {
    const code = this.getStatusCode(pyro);
    return this.formatAlertLevel(code);
  }

  protected formatAlertLevel(level: string | null): string {
    switch (level) {
      case 'Expire':
        return 'Expiré';
      case '15jours':
        return 'Alerte 15 jours';
      case '1mois':
        return 'Alerte 1 mois';
      case '2mois':
        return 'Alerte 2 mois';
      case '3mois':
        return 'Alerte 3 mois';
      case 'valid':
        return 'Valide';
      default:
        return 'Aucun agrément';
    }
  }

  protected getBadgeClass(level: string | null): string {
    switch (level) {
      case 'Expire':
      case '15jours':
        return 'badge badge-danger';
      case '1mois':
      case '2mois':
        return 'badge badge-warning';
      case '3mois':
        return 'badge badge-info';
      case 'valid':
        return 'badge badge-success';
      default:
        return 'badge badge-neutral';
    }
  }

  protected formatDaysRemaining(days: number): string {
    if (days < 0) return `Expiré depuis ${Math.abs(days)} j`;
    if (days === 0) return "Expire aujourd'hui";
    return `Dans ${days} j`;
  }
}
