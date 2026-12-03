import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { CUSTOMER_SEGMENTS, Customer } from '../customers/customers';

export interface Contact {
  id: number;
  name: string | null;
  title: string | null;
  role: string | null;
  email: string | null;
  customerId: number;
  customerName: string | null;
  interactionsCount: number;
}

export interface CustomerHistoryItem {
  type: 'Call' | 'Email' | 'Meeting' | 'Quotation' | 'Order' | string;
  date: string | null;
  summary: string | null;
  sourceId: number;
  contactName: string | null;
}

export interface CustomerHistory {
  customerId: number;
  customerName: string | null;
  items: CustomerHistoryItem[];
}

@Component({
  selector: 'app-customer-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './customer-detail.html',
  styleUrl: './customer-detail.css',
})
export class CustomerDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly customer = signal<Customer | null>(null);
  protected readonly contacts = signal<Contact[]>([]);
  protected readonly historyItems = signal<CustomerHistoryItem[]>([]);

  protected readonly customerActionError = signal<string | null>(null);
  protected readonly noteSaved = signal(false);
  protected readonly noteError = signal<string | null>(null);
  protected readonly contactError = signal<string | null>(null);
  protected readonly interactionError = signal<string | null>(null);

  protected readonly segmentOptions = computed(() => {
    const current = this.customer()?.customerType?.label?.trim();
    const list = [...CUSTOMER_SEGMENTS];
    if (current && !list.includes(current)) {
      list.unshift(current);
    }
    return list;
  });

  private customerId = 0;

  // Édition de la fiche client
  protected editingCustomer = false;
  protected editName = '';
  protected editCustomerTypeLabel = CUSTOMER_SEGMENTS[4];
  protected editEmail = '';
  protected editPhone = '';
  protected editAddress = '';

  // Suivi des opportunités & notes
  protected opportunityNote = '';

  // Ajout de contact
  protected contactName = '';
  protected contactTitle = '';
  protected contactRole = '';
  protected contactEmail = '';

  // Édition de contact
  protected editingContactId: number | null = null;
  protected editContactName = '';
  protected editContactTitle = '';
  protected editContactRole = '';
  protected editContactEmail = '';

  // Ajout d'interaction
  protected interactionContactId: number | null = null;
  protected interactionChannel: 'call' | 'email' | 'meeting' = 'call';
  protected interactionDate = new Date().toISOString().slice(0, 10);
  protected interactionContent = '';

  // Édition d'interaction
  protected editingInteractionKey: string | null = null;
  protected editInteractionId: number | null = null;
  protected editInteractionContactId: number | null = null;
  protected editInteractionChannel: 'call' | 'email' | 'meeting' = 'call';
  protected editInteractionDate = '';
  protected editInteractionContent = '';

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('Identifiant client manquant.');
      this.loading.set(false);
      return;
    }
    this.customerId = Number(id);
    this.loadData();
  }

  private loadData(): void {
    this.error.set(null);
    forkJoin({
      customer: this.http.get<Customer>(`/Api/Customers/${this.customerId}`),
      contacts: this.http.get<Contact[]>(`/Api/Contacts?customerId=${this.customerId}`),
      history: this.http.get<CustomerHistory>(`/Api/Customers/${this.customerId}/History`),
    }).subscribe({
      next: ({ customer, contacts, history }) => {
        this.customer.set(customer);
        this.opportunityNote = customer?.note ?? '';
        this.contacts.set(contacts);
        if (contacts.length > 0 && !contacts.some((c) => c.id === Number(this.interactionContactId))) {
          this.interactionContactId = contacts[0].id;
        } else if (contacts.length === 0) {
          this.interactionContactId = null;
        }
        this.historyItems.set(history?.items ?? []);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger la fiche client.');
        this.loading.set(false);
      },
    });
  }

  protected startEditCustomer(): void {
    const c = this.customer();
    if (!c) return;
    this.customerActionError.set(null);
    this.editName = c.name ?? '';
    this.editCustomerTypeLabel = c.customerType?.label?.trim() || CUSTOMER_SEGMENTS[4];
    this.editEmail = c.email ?? '';
    this.editPhone = c.phone ?? '';
    this.editAddress = c.address ?? '';
    this.editingCustomer = true;
  }

  protected cancelEditCustomer(): void {
    this.editingCustomer = false;
    this.customerActionError.set(null);
  }

  protected saveCustomer(): void {
    const c = this.customer();
    if (!c || !this.editName.trim()) return;
    this.customerActionError.set(null);

    this.http
      .put<Customer>(`/Api/Customers/${this.customerId}`, {
        id: this.customerId,
        name: this.editName.trim(),
        email: this.editEmail.trim() || null,
        phone: this.editPhone.trim() || null,
        address: this.editAddress.trim() || null,
        note: this.opportunityNote.trim() || null,
        customerTypeLabel: this.editCustomerTypeLabel,
      })
      .subscribe({
        next: (updated) => {
          this.customer.set(updated);
          this.editingCustomer = false;
        },
        error: (err) => {
          this.customerActionError.set(
            this.extractError(err, 'Erreur lors de la mise à jour de la fiche client.')
          );
        },
      });
  }

  protected deleteCustomer(): void {
    const c = this.customer();
    if (!c) return;
    if (!confirm(`Supprimer définitivement la fiche « ${c.name} » ?`)) return;
    this.customerActionError.set(null);

    this.http.delete(`/Api/Customers/${this.customerId}`).subscribe({
      next: () => {
        this.router.navigate(['/customers']);
      },
      error: (err) => {
        this.customerActionError.set(
          this.extractError(err, 'Impossible de supprimer cette fiche client.')
        );
      },
    });
  }

  protected saveNote(): void {
    const c = this.customer();
    if (!c) return;
    this.noteSaved.set(false);
    this.noteError.set(null);
    const typeLabel = c.customerType?.label?.trim() || CUSTOMER_SEGMENTS[4];
    this.http
      .put<Customer>(`/Api/Customers/${this.customerId}`, {
        id: this.customerId,
        name: c.name,
        email: c.email,
        phone: c.phone,
        address: c.address,
        note: this.opportunityNote.trim() || null,
        customerTypeLabel: typeLabel,
      })
      .subscribe({
        next: (updated) => {
          this.customer.set(updated);
          this.noteSaved.set(true);
        },
        error: (err) => {
          this.noteError.set(this.extractError(err, "Erreur lors de l'enregistrement."));
        },
      });
  }

  protected addContact(): void {
    if (!this.contactName.trim()) return;
    this.contactError.set(null);
    this.http
      .post('/Api/Contacts', {
        customerId: this.customerId,
        name: this.contactName.trim(),
        title: this.contactTitle.trim() || null,
        role: this.contactRole.trim() || null,
        email: this.contactEmail.trim() || null,
      })
      .subscribe({
        next: () => {
          this.contactName = '';
          this.contactTitle = '';
          this.contactRole = '';
          this.contactEmail = '';
          this.loadData();
        },
        error: (err) =>
          this.contactError.set(this.extractError(err, "Erreur lors de l'ajout du contact.")),
      });
  }

  protected startEditContact(ct: Contact): void {
    this.contactError.set(null);
    this.editingContactId = ct.id;
    this.editContactName = ct.name ?? '';
    this.editContactTitle = ct.title ?? '';
    this.editContactRole = ct.role ?? '';
    this.editContactEmail = ct.email ?? '';
  }

  protected cancelEditContact(): void {
    this.editingContactId = null;
    this.contactError.set(null);
  }

  protected saveContact(contactId: number): void {
    if (!this.editContactName.trim()) return;
    this.contactError.set(null);
    this.http
      .put(`/Api/Contacts/${contactId}`, {
        id: contactId,
        customerId: this.customerId,
        name: this.editContactName.trim(),
        title: this.editContactTitle.trim() || null,
        role: this.editContactRole.trim() || null,
        email: this.editContactEmail.trim() || null,
      })
      .subscribe({
        next: () => {
          this.editingContactId = null;
          this.loadData();
        },
        error: (err) =>
          this.contactError.set(
            this.extractError(err, 'Erreur lors de la modification du contact.')
          ),
      });
  }

  protected deleteContact(ct: Contact): void {
    if (!confirm(`Supprimer le contact « ${ct.name || 'sans nom'} » ?`)) return;
    this.contactError.set(null);
    this.http.delete(`/Api/Contacts/${ct.id}`).subscribe({
      next: () => {
        if (this.editingContactId === ct.id) {
          this.editingContactId = null;
        }
        this.loadData();
      },
      error: (err) =>
        this.contactError.set(this.extractError(err, 'Impossible de supprimer ce contact.')),
    });
  }

  protected addInteraction(): void {
    if (!this.interactionContent.trim() || !this.interactionContactId) return;
    this.interactionError.set(null);
    const text = this.interactionContent.trim();
    const dateValue = this.interactionDate
      ? new Date(`${this.interactionDate}T12:00:00`).toISOString()
      : new Date().toISOString();

    this.http
      .post('/Api/Interactions', {
        contactId: Number(this.interactionContactId),
        dateTime: dateValue,
        call: this.interactionChannel === 'call' ? text : null,
        email: this.interactionChannel === 'email' ? text : null,
        meeting: this.interactionChannel === 'meeting' ? text : null,
      })
      .subscribe({
        next: () => {
          this.interactionContent = '';
          this.loadData();
        },
        error: (err) =>
          this.interactionError.set(
            this.extractError(err, "Erreur lors de l'ajout de l'interaction.")
          ),
      });
  }

  protected isInteraction(type: string): boolean {
    return type === 'Call' || type === 'Email' || type === 'Meeting';
  }

  protected startEditInteraction(item: CustomerHistoryItem): void {
    this.interactionError.set(null);
    this.editingInteractionKey = `${item.type}-${item.sourceId}`;
    this.editInteractionId = item.sourceId;
    this.editInteractionDate = item.date ? item.date.slice(0, 10) : '';
    this.editInteractionChannel =
      item.type === 'Email' ? 'email' : item.type === 'Meeting' ? 'meeting' : 'call';
    const matchedContact = this.contacts().find((c) => c.name === item.contactName);
    this.editInteractionContactId = matchedContact?.id ?? null;
    this.editInteractionContent = item.summary ?? '';
  }

  protected cancelEditInteraction(): void {
    this.editingInteractionKey = null;
    this.editInteractionId = null;
    this.interactionError.set(null);
  }

  protected saveInteraction(): void {
    if (!this.editInteractionId || !this.editInteractionContent.trim()) return;
    this.interactionError.set(null);
    const text = this.editInteractionContent.trim();
    const payload: Record<string, unknown> = {
      call: this.editInteractionChannel === 'call' ? text : null,
      email: this.editInteractionChannel === 'email' ? text : null,
      meeting: this.editInteractionChannel === 'meeting' ? text : null,
    };
    if (this.editInteractionDate) {
      payload['dateTime'] = new Date(`${this.editInteractionDate}T12:00:00`).toISOString();
    }
    if (this.editInteractionContactId) {
      payload['contactId'] = Number(this.editInteractionContactId);
    }

    this.http.put(`/Api/Interactions/${this.editInteractionId}`, payload).subscribe({
      next: () => {
        this.editingInteractionKey = null;
        this.editInteractionId = null;
        this.loadData();
      },
      error: (err) =>
        this.interactionError.set(
          this.extractError(err, "Erreur lors de la modification de l'interaction.")
        ),
    });
  }

  protected deleteInteraction(item: CustomerHistoryItem): void {
    if (!confirm('Supprimer cette interaction ?')) return;
    this.interactionError.set(null);
    this.http.delete(`/Api/Interactions/${item.sourceId}`).subscribe({
      next: () => {
        if (this.editInteractionId === item.sourceId) {
          this.editingInteractionKey = null;
          this.editInteractionId = null;
        }
        this.loadData();
      },
      error: (err) =>
        this.interactionError.set(
          this.extractError(err, "Impossible de supprimer cette interaction.")
        ),
    });
  }

  protected formatHistoryType(type: string): string {
    switch (type) {
      case 'Call':
        return 'Appel';
      case 'Email':
        return 'Email';
      case 'Meeting':
        return 'Réunion';
      case 'Quotation':
        return 'Devis';
      case 'Order':
        return 'Commande';
      default:
        return type;
    }
  }

  private extractError(err: unknown, fallback: string): string {
    const httpErr = err as {
      error?: { message?: string; errors?: Record<string, string[]> };
    };
    const errors = httpErr?.error?.errors;
    if (errors) {
      const first = Object.values(errors).flat().find((m) => !!m);
      if (first) return first;
    }
    return httpErr?.error?.message || fallback;
  }
}
