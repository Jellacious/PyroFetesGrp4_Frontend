import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

export interface CustomerType {
  id: number;
  label: string;
}

export interface Customer {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  note: string | null;
  customerType: CustomerType | null;
  isClient: boolean;
  showsCount: number;
}

export const CUSTOMER_SEGMENTS: readonly string[] = [
  'Client privé',
  'Collectivités',
  'Particuliers',
  'Domaines et châteaux',
  'Entreprises',
];

@Component({
  selector: 'app-customers',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './customers.html',
  styleUrl: './customers.css',
})
export class CustomersComponent implements OnInit {
  private readonly http = inject(HttpClient);

  protected readonly segments = CUSTOMER_SEGMENTS;
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly customers = signal<Customer[]>([]);
  protected readonly availableTypes = signal<string[]>([...CUSTOMER_SEGMENTS]);

  protected search = '';
  protected statusFilter: 'all' | 'client' | 'prospect' = 'all';
  protected typeFilter = '';

  protected showForm = false;
  protected newName = '';
  protected newEmail = '';
  protected newPhone = '';
  protected newAddress = '';
  protected newNote = '';
  protected newCustomerTypeLabel = CUSTOMER_SEGMENTS[4];

  ngOnInit(): void {
    this.loadCustomers(true);
  }

  protected loadCustomers(refreshKnownTypes = false): void {
    this.loading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (this.search.trim()) {
      params = params.set('search', this.search.trim());
    }
    if (this.typeFilter) {
      params = params.set('customerTypeLabel', this.typeFilter);
    }
    if (this.statusFilter === 'client') {
      params = params.set('isClient', 'true');
    } else if (this.statusFilter === 'prospect') {
      params = params.set('isClient', 'false');
    }

    this.http.get<Customer[]>('/Api/Customers', { params }).subscribe({
      next: (data) => {
        this.customers.set(data);
        if (refreshKnownTypes) {
          const merged = new Set<string>(CUSTOMER_SEGMENTS);
          for (const c of data) {
            const label = c.customerType?.label?.trim();
            if (label) {
              merged.add(label);
            }
          }
          this.availableTypes.set(Array.from(merged).sort((a, b) => a.localeCompare(b, 'fr')));
        }
        this.loading.set(false);
      },
      error: () => {
        this.error.set("Impossible de charger la liste des clients depuis l'API.");
        this.loading.set(false);
      },
    });
  }

  protected resetFilters(): void {
    this.search = '';
    this.statusFilter = 'all';
    this.typeFilter = '';
    this.loadCustomers(true);
  }

  protected createCustomer(): void {
    if (!this.newName.trim()) return;
    this.formError.set(null);
    this.http
      .post('/Api/Customers', {
        name: this.newName.trim(),
        email: this.newEmail.trim() || null,
        phone: this.newPhone.trim() || null,
        address: this.newAddress.trim() || null,
        note: this.newNote.trim() || null,
        customerTypeLabel: this.newCustomerTypeLabel,
      })
      .subscribe({
        next: () => {
          this.newName = '';
          this.newEmail = '';
          this.newPhone = '';
          this.newAddress = '';
          this.newNote = '';
          this.showForm = false;
          this.loadCustomers(true);
        },
        error: () => {
          this.formError.set('Erreur lors de la création de la fiche client.');
        },
      });
  }
}
