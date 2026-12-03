import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

interface ServiceType {
  id: number;
  label?: string;
}

interface ServiceProvider {
  id: number;
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  serviceTypes?: ServiceType[];
}

interface ShowOption {
  id: number;
  label?: string;
  date?: string;
  duration?: string;
  address?: string;
  customerId?: number;
}

interface ProviderHistoryItem {
  showId: number;
  showLabel?: string;
  showDate?: string;
  showDuration?: string;
  showAddress?: string;
  price?: number | null;
  subject?: string;
}

@Component({
  selector: 'app-provider-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './provider-detail.html',
  styleUrl: './provider-detail.css',
})
export class ProviderDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly actionMessage = signal<string | null>(null);
  protected readonly provider = signal<ServiceProvider | null>(null);
  protected readonly history = signal<ProviderHistoryItem[]>([]);
  protected readonly serviceTypes = signal<ServiceType[]>([]);
  protected readonly shows = signal<ShowOption[]>([]);
  private providerId = 0;

  // Édition du prestataire
  protected editingProvider = false;
  protected editName = '';
  protected editEmail = '';
  protected editPhone = '';
  protected editAddress = '';

  // Association d'un type de prestation
  protected selectedServiceTypeId: number | null = null;

  // Ajout d'un contrat
  protected showId: number | null = null;
  protected price: number | null = null;
  protected subject = '';

  // Édition d'un contrat existant
  protected editingContractShowId: number | null = null;
  protected editContractPrice: number | null = null;
  protected editContractSubject = '';

  protected readonly availableServiceTypes = computed(() => {
    const linkedIds = new Set((this.provider()?.serviceTypes ?? []).map((t) => t.id));
    return this.serviceTypes().filter((t) => !linkedIds.has(t.id));
  });

  protected readonly availableShows = computed(() => {
    const contractedShowIds = new Set(this.history().map((h) => h.showId));
    return this.shows().filter((s) => !contractedShowIds.has(s.id));
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('Identifiant prestataire manquant.');
      this.loading.set(false);
      return;
    }
    this.providerId = Number(id);
    this.loadData();
  }

  private loadData(): void {
    this.error.set(null);
    forkJoin({
      provider: this.http.get<ServiceProvider>(`/Api/ServiceProviders/${this.providerId}`),
      history: this.http.get<ProviderHistoryItem[]>(
        `/Api/ServiceProviders/${this.providerId}/History`,
      ),
      serviceTypes: this.http.get<ServiceType[]>('/Api/ServiceTypes'),
      shows: this.http.get<ShowOption[]>('/Api/Shows'),
    }).subscribe({
      next: ({ provider, history, serviceTypes, shows }) => {
        this.provider.set(provider);
        this.history.set(Array.isArray(history) ? history : []);
        this.serviceTypes.set(Array.isArray(serviceTypes) ? serviceTypes : []);
        this.shows.set(Array.isArray(shows) ? shows : []);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger la fiche prestataire.');
        this.loading.set(false);
      },
    });
  }

  protected startEditProvider(): void {
    const p = this.provider();
    if (!p) return;
    this.editName = p.name || '';
    this.editEmail = p.email || '';
    this.editPhone = p.phone || '';
    this.editAddress = p.address || '';
    this.editingProvider = true;
    this.actionError.set(null);
    this.actionMessage.set(null);
  }

  protected cancelEditProvider(): void {
    this.editingProvider = false;
  }

  protected saveProvider(): void {
    if (!this.editName.trim()) return;
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.http
      .put<ServiceProvider>(`/Api/ServiceProviders/${this.providerId}`, {
        name: this.editName.trim(),
        email: this.editEmail.trim(),
        phone: this.editPhone.trim(),
        address: this.editAddress.trim(),
      })
      .subscribe({
        next: () => {
          this.editingProvider = false;
          this.actionMessage.set('Informations du prestataire mises à jour.');
          this.loadData();
        },
        error: () => this.actionError.set('Erreur lors de la modification du prestataire.'),
      });
  }

  protected deleteProvider(): void {
    const p = this.provider();
    if (!confirm(`Supprimer le prestataire "${p?.name || '#' + this.providerId}" ?`)) {
      return;
    }
    this.actionError.set(null);
    this.http.delete(`/Api/ServiceProviders/${this.providerId}`).subscribe({
      next: () => this.router.navigate(['/providers']),
      error: () =>
        this.actionError.set(
          'Impossible de supprimer ce prestataire (vérifiez qu’il n’a plus de contrats associés).',
        ),
    });
  }

  protected attachServiceType(): void {
    if (!this.selectedServiceTypeId) return;
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.http
      .post(`/Api/ServiceProviders/${this.providerId}/ServiceTypes/${this.selectedServiceTypeId}`, {})
      .subscribe({
        next: () => {
          this.selectedServiceTypeId = null;
          this.actionMessage.set('Type de prestation associé au prestataire.');
          this.loadData();
        },
        error: () =>
          this.actionError.set(
            "Impossible d'associer ce type de prestation (peut-être déjà associé).",
          ),
      });
  }

  protected detachServiceType(serviceTypeId: number): void {
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.http
      .delete(`/Api/ServiceProviders/${this.providerId}/ServiceTypes/${serviceTypeId}`)
      .subscribe({
        next: () => {
          this.actionMessage.set('Type de prestation retiré.');
          this.loadData();
        },
        error: () =>
          this.actionError.set('Impossible de retirer ce type de prestation.'),
      });
  }

  protected addContract(): void {
    if (!this.showId) return;
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.http
      .post('/Api/Contracts', {
        showId: Number(this.showId),
        serviceProviderId: this.providerId,
        price: this.price != null ? Number(this.price) : null,
        subject: this.subject.trim() || null,
      })
      .subscribe({
        next: () => {
          this.showId = null;
          this.price = null;
          this.subject = '';
          this.actionMessage.set('Contrat ajouté.');
          this.loadData();
        },
        error: () =>
          this.actionError.set("Erreur lors de l'ajout du contrat."),
      });
  }

  protected startEditContract(c: ProviderHistoryItem): void {
    this.editingContractShowId = c.showId;
    this.editContractPrice = c.price ?? null;
    this.editContractSubject = c.subject || '';
    this.actionError.set(null);
    this.actionMessage.set(null);
  }

  protected cancelEditContract(): void {
    this.editingContractShowId = null;
  }

  protected saveContract(showId: number): void {
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.http
      .put(`/Api/Contracts/${showId}/${this.providerId}`, {
        price: this.editContractPrice != null ? Number(this.editContractPrice) : null,
        subject: this.editContractSubject.trim(),
      })
      .subscribe({
        next: () => {
          this.editingContractShowId = null;
          this.actionMessage.set('Contrat mis à jour.');
          this.loadData();
        },
        error: () => this.actionError.set('Erreur lors de la modification du contrat.'),
      });
  }

  protected deleteContract(c: ProviderHistoryItem): void {
    if (!confirm(`Supprimer le contrat pour "${c.showLabel || 'Spectacle #' + c.showId}" ?`)) {
      return;
    }
    this.actionError.set(null);
    this.actionMessage.set(null);
    this.http.delete(`/Api/Contracts/${c.showId}/${this.providerId}`).subscribe({
      next: () => {
        this.actionMessage.set('Contrat supprimé.');
        this.loadData();
      },
      error: () => this.actionError.set('Erreur lors de la suppression du contrat.'),
    });
  }
}
