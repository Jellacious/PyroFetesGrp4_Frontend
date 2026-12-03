import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import {
  ApprovalAlertDto,
  ApprovalDto,
  PyrotechnicianDto,
} from '../pyrotechnicians/pyrotechnicians';

interface AssignmentDto {
  showId: number;
  showLabel: string | null;
  showDate: string | null;
  showDuration: string | null;
  showAddress: string | null;
  pyrotechnicianId: number;
  pyrotechnicianName: string | null;
}

interface ShowOptionDto {
  id: number;
  label: string | null;
  date: string | null;
  duration: string | null;
  address: string | null;
  customerId: number;
}

@Component({
  selector: 'app-pyrotechnician-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './pyrotechnician-detail.html',
  styleUrl: './pyrotechnician-detail.css',
})
export class PyrotechnicianDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly pyro = signal<PyrotechnicianDto | null>(null);
  protected readonly alert = signal<ApprovalAlertDto | null>(null);
  protected readonly assignments = signal<AssignmentDto[]>([]);
  protected readonly shows = signal<ShowOptionDto[]>([]);
  private pyroId = 0;

  protected readonly availableShows = computed(() => {
    const assignedIds = new Set(this.assignments().map((a) => a.showId));
    return this.shows().filter((s) => !assignedIds.has(s.id));
  });

  // Edition fiche artificier
  protected editingPyro = false;
  protected editName = '';
  protected editLicense = '';

  // Ajout agrément / renouvellement
  protected obtainedDate = '';
  protected filePathCertification = '';

  // Edition agrément
  protected editingApprovalId: number | null = null;
  protected editApprovalDate = '';
  protected editApprovalFile = '';

  // Ajout affectation spectacle
  protected selectedShowId = '';

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('Identifiant artificier manquant.');
      this.loading.set(false);
      return;
    }
    this.pyroId = Number(id);
    this.loadData();
  }

  private loadData(): void {
    this.error.set(null);
    this.actionError.set(null);
    const assignParams = new HttpParams().set('pyrotechnicianId', this.pyroId);

    forkJoin({
      pyro: this.http.get<PyrotechnicianDto>(`/Api/Pyrotechnicians/${this.pyroId}`),
      alerts: this.http.get<ApprovalAlertDto[]>('/Api/Approvals/Alerts'),
      assignments: this.http.get<AssignmentDto[]>('/Api/Pyrotechnicians/Assignments', {
        params: assignParams,
      }),
      shows: this.http.get<ShowOptionDto[]>('/Api/Shows'),
    }).subscribe({
      next: ({ pyro, alerts, assignments, shows }) => {
        this.pyro.set(pyro);
        this.alert.set(alerts.find((a) => a.pyrotechnicianId === this.pyroId) ?? null);
        this.assignments.set(assignments);
        this.shows.set(shows);
        this.loading.set(false);
      },
      error: () => {
        this.error.set("Impossible de charger la fiche de l'artificier.");
        this.loading.set(false);
      },
    });
  }

  protected startEditPyro(): void {
    const p = this.pyro();
    if (!p) return;
    this.editName = p.name || '';
    this.editLicense = p.licenseNumber || '';
    this.editingPyro = true;
  }

  protected savePyro(): void {
    if (!this.editName.trim()) return;
    this.http
      .put<PyrotechnicianDto>(`/Api/Pyrotechnicians/${this.pyroId}`, {
        name: this.editName.trim(),
        licenseNumber: this.editLicense.trim(),
      })
      .subscribe({
        next: () => {
          this.editingPyro = false;
          this.loadData();
        },
        error: () => this.error.set("Erreur lors de la mise à jour de l'artificier."),
      });
  }

  protected deletePyro(): void {
    const p = this.pyro();
    if (!p) return;
    if (!confirm(`Supprimer définitivement l'artificier « ${p.name || '#' + p.id} » ?`)) {
      return;
    }
    this.http.delete(`/Api/Pyrotechnicians/${this.pyroId}`).subscribe({
      next: () => this.router.navigate(['/pyrotechnicians']),
      error: () => this.error.set("Erreur lors de la suppression de l'artificier."),
    });
  }

  protected addApproval(): void {
    if (!this.obtainedDate) return;
    this.http
      .post('/Api/Approvals', {
        pyrotechnicianId: this.pyroId,
        obtainedDate: new Date(this.obtainedDate).toISOString(),
        filePathCertification: this.filePathCertification.trim() || null,
      })
      .subscribe({
        next: () => {
          this.obtainedDate = '';
          this.filePathCertification = '';
          this.loadData();
        },
        error: () => this.error.set("Erreur lors de l'ajout de l'agrément."),
      });
  }

  protected startEditApproval(a: ApprovalDto): void {
    this.editingApprovalId = a.id;
    this.editApprovalDate = a.obtainedDate ? a.obtainedDate.slice(0, 10) : '';
    this.editApprovalFile = a.filePathCertification || '';
  }

  protected cancelEditApproval(): void {
    this.editingApprovalId = null;
    this.editApprovalDate = '';
    this.editApprovalFile = '';
  }

  protected saveApproval(approvalId: number): void {
    if (!this.editApprovalDate) return;
    this.http
      .put(`/Api/Approvals/${approvalId}`, {
        obtainedDate: new Date(this.editApprovalDate).toISOString(),
        filePathCertification: this.editApprovalFile.trim(),
      })
      .subscribe({
        next: () => {
          this.cancelEditApproval();
          this.loadData();
        },
        error: () => this.error.set("Erreur lors de la modification de l'agrément."),
      });
  }

  protected deleteApproval(approvalId: number): void {
    if (!confirm('Supprimer cet agrément de l’historique ?')) return;
    this.http.delete(`/Api/Approvals/${approvalId}`).subscribe({
      next: () => this.loadData(),
      error: () => this.error.set("Erreur lors de la suppression de l'agrément."),
    });
  }

  protected addAssignment(): void {
    if (!this.selectedShowId) return;
    this.actionError.set(null);
    this.http
      .post('/Api/Pyrotechnicians/Assignments', {
        showId: Number(this.selectedShowId),
        pyrotechnicianId: this.pyroId,
      })
      .subscribe({
        next: () => {
          this.selectedShowId = '';
          this.loadData();
        },
        error: (err) => {
          if (err?.status === 409) {
            this.actionError.set('Cet artificier est déjà affecté à ce spectacle.');
          } else {
            this.actionError.set("Erreur lors de l'affectation au spectacle.");
          }
        },
      });
  }

  protected removeAssignment(a: AssignmentDto): void {
    if (!confirm(`Retirer cet artificier du spectacle « ${a.showLabel || '#' + a.showId} » ?`)) {
      return;
    }
    this.actionError.set(null);
    this.http.delete(`/Api/Pyrotechnicians/Assignments/${a.showId}/${this.pyroId}`).subscribe({
      next: () => this.loadData(),
      error: () => this.actionError.set("Erreur lors de la suppression de l'affectation."),
    });
  }

  protected getExpirationDate(obtainedDate: string | null): Date | null {
    if (!obtainedDate) return null;
    const d = new Date(obtainedDate);
    d.setFullYear(d.getFullYear() + 5);
    return d;
  }

  protected getLatestExpirationDate(): Date | null {
    const latest = this.pyro()?.approvals?.find((a) => !!a.obtainedDate);
    return this.getExpirationDate(latest?.obtainedDate ?? null);
  }

  protected getCurrentStatusCode(): string {
    const a = this.alert();
    if (a?.alertLevel) return a.alertLevel;
    const approvals = this.pyro()?.approvals;
    if (!approvals?.length || !approvals.some((x) => !!x.obtainedDate)) return 'none';
    return 'valid';
  }

  protected getApprovalType(index: number, total: number): string {
    // Backend returns approvals ordered by ObtainedDate DESC (newest first)
    return index === total - 1 ? 'Initial' : 'Renouvellement';
  }

  protected getApprovalRowStatus(a: ApprovalDto, index: number): { label: string; cls: string } {
    if (index > 0) {
      return { label: 'Historique', cls: 'badge badge-neutral' };
    }
    const code = this.getCurrentStatusCode();
    return { label: this.formatAlertLevel(code), cls: this.getBadgeClass(code) };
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
