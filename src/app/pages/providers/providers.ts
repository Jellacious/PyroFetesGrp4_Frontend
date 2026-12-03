import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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

interface ContractSummary {
  showId: number;
  serviceProviderId: number;
  price?: number | null;
}

@Component({
  selector: 'app-providers',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './providers.html',
  styleUrl: './providers.css',
})
export class ProvidersComponent implements OnInit {
  private readonly http = inject(HttpClient);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly providers = signal<ServiceProvider[]>([]);
  protected readonly serviceTypes = signal<ServiceType[]>([]);
  protected readonly contracts = signal<ContractSummary[]>([]);

  protected readonly search = signal('');
  protected readonly selectedTypeId = signal<number | null>(null);

  protected showForm = false;
  protected newName = '';
  protected newEmail = '';
  protected newPhone = '';
  protected newAddress = '';
  protected newServiceTypeId: number | null = null;

  protected showTypeForm = false;
  protected newTypeLabel = '';

  protected readonly tariffByProvider = computed(() => {
    const map = new Map<number, number[]>();
    for (const c of this.contracts()) {
      if (c.price != null) {
        const list = map.get(c.serviceProviderId) ?? [];
        list.push(c.price);
        map.set(c.serviceProviderId, list);
      }
    }
    const result = new Map<number, string>();
    const fmt = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' €';
    for (const [providerId, prices] of map.entries()) {
      const min = Math.min(...prices);
      const max = Math.max(...prices);
      result.set(providerId, min === max ? fmt(min) : `${fmt(min)} – ${fmt(max)}`);
    }
    return result;
  });

  protected readonly filteredProviders = computed(() => {
    const q = this.search().trim().toLowerCase();
    const typeId = this.selectedTypeId();

    return this.providers().filter((p) => {
      const matchSearch =
        !q ||
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.email && p.email.toLowerCase().includes(q)) ||
        (p.phone && p.phone.toLowerCase().includes(q)) ||
        (p.address && p.address.toLowerCase().includes(q));
      const matchType =
        typeId == null || (p.serviceTypes ?? []).some((t) => t.id === typeId);
      return matchSearch && matchType;
    });
  });

  ngOnInit(): void {
    this.loadData();
  }

  protected loadData(): void {
    this.error.set(null);
    forkJoin({
      providers: this.http.get<ServiceProvider[]>('/Api/ServiceProviders'),
      serviceTypes: this.http.get<ServiceType[]>('/Api/ServiceTypes'),
      contracts: this.http.get<ContractSummary[]>('/Api/Contracts'),
    }).subscribe({
      next: ({ providers, serviceTypes, contracts }) => {
        this.providers.set(providers);
        this.serviceTypes.set(serviceTypes);
        this.contracts.set(Array.isArray(contracts) ? contracts : []);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger la liste des prestataires.');
        this.loading.set(false);
      },
    });
  }

  protected getTariffLabel(providerId: number): string {
    return this.tariffByProvider().get(providerId) ?? '—';
  }

  protected createProvider(): void {
    if (!this.newName.trim()) return;
    this.actionError.set(null);
    this.http
      .post<ServiceProvider>('/Api/ServiceProviders', {
        name: this.newName.trim(),
        email: this.newEmail.trim() || null,
        phone: this.newPhone.trim() || null,
        address: this.newAddress.trim() || null,
      })
      .subscribe({
        next: (created) => {
          const finish = () => {
            this.newName = '';
            this.newEmail = '';
            this.newPhone = '';
            this.newAddress = '';
            this.newServiceTypeId = null;
            this.showForm = false;
            this.loadData();
          };

          if (created?.id && this.newServiceTypeId) {
            this.http
              .post(`/Api/ServiceProviders/${created.id}/ServiceTypes/${this.newServiceTypeId}`, {})
              .subscribe({ next: finish, error: finish });
          } else {
            finish();
          }
        },
        error: () => this.actionError.set('Erreur lors de la création du prestataire.'),
      });
  }

  protected deleteProvider(provider: ServiceProvider): void {
    if (!confirm(`Supprimer le prestataire "${provider.name || '#' + provider.id}" ?`)) {
      return;
    }
    this.actionError.set(null);
    this.http.delete(`/Api/ServiceProviders/${provider.id}`).subscribe({
      next: () => this.loadData(),
      error: () =>
        this.actionError.set(
          'Impossible de supprimer ce prestataire (vérifiez qu’il n’a plus de contrats associés).',
        ),
    });
  }

  protected createServiceType(): void {
    const label = this.newTypeLabel.trim();
    if (!label) return;
    this.actionError.set(null);
    this.http.post<ServiceType>('/Api/ServiceTypes', { label }).subscribe({
      next: () => {
        this.newTypeLabel = '';
        this.loadData();
      },
      error: () => this.actionError.set('Erreur lors de la création du type de prestation.'),
    });
  }
}
