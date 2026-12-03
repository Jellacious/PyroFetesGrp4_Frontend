import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CUSTOMER_SEGMENTS, CustomerType } from '../customers/customers';

export interface CustomerTypeRevenue {
  customerType: CustomerType | null;
  customersCount: number;
  showsCount: number;
  quotationsCount: number;
  totalRevenue: number;
}

export interface CustomerRevenue {
  customerId: number;
  customerName: string | null;
  customerType: CustomerType | null;
  isClient: boolean;
  showsCount: number;
  quotationsCount: number;
  totalRevenue: number;
}

export interface CustomerReporting {
  totalRevenue: number;
  customersCount: number;
  clientsCount: number;
  prospectsCount: number;
  byCustomerType: CustomerTypeRevenue[];
  byCustomer: CustomerRevenue[];
}

@Component({
  selector: 'app-reporting',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './reporting.html',
  styleUrl: './reporting.css',
})
export class ReportingComponent implements OnInit {
  private readonly http = inject(HttpClient);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly reporting = signal<CustomerReporting | null>(null);
  protected readonly availableTypes = signal<string[]>([...CUSTOMER_SEGMENTS]);

  protected typeFilter = '';

  protected readonly conversionRate = computed(() => {
    const r = this.reporting();
    if (!r || !r.customersCount) return 0;
    return Math.round((r.clientsCount / r.customersCount) * 100);
  });

  ngOnInit(): void {
    this.loadReporting(true);
  }

  protected loadReporting(refreshKnownTypes = false): void {
    this.loading.set(true);
    this.error.set(null);

    let params = new HttpParams();
    if (this.typeFilter) {
      params = params.set('customerTypeLabel', this.typeFilter);
    }

    this.http.get<CustomerReporting>('/Api/Customers/Reporting', { params }).subscribe({
      next: (data) => {
        this.reporting.set(data);
        if (refreshKnownTypes) {
          const merged = new Set<string>(CUSTOMER_SEGMENTS);
          for (const t of data.byCustomerType ?? []) {
            const label = t.customerType?.label?.trim();
            if (label) {
              merged.add(label);
            }
          }
          this.availableTypes.set(Array.from(merged).sort((a, b) => a.localeCompare(b, 'fr')));
        }
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger le reporting clients.');
        this.loading.set(false);
      },
    });
  }

  protected resetFilter(): void {
    this.typeFilter = '';
    this.loadReporting(true);
  }
}
