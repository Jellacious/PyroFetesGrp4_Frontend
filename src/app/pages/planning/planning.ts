import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

export interface PlanningSlotDto {
  showId: number;
  title: string | null;
  location: string | null;
  startDate: string | null;
  endDate: string | null;
}

export interface PyrotechnicianPlanningDto {
  pyrotechnicianId: number;
  pyrotechnicianName: string | null;
  slots: PlanningSlotDto[];
}

interface ShowOptionDto {
  id: number;
  label: string | null;
  date: string | null;
  duration: string | null;
  address: string | null;
  customerId: number;
}

interface CalendarDay {
  day: number;
  weekday: string;
  isWeekend: boolean;
  isToday: boolean;
}

interface FlattenedAssignment {
  pyrotechnicianId: number;
  pyrotechnicianName: string;
  slot: PlanningSlotDto;
}

const MONTH_NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

const WEEKDAY_INITIALS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

@Component({
  selector: 'app-planning',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './planning.html',
  styleUrl: './planning.css',
})
export class PlanningComponent implements OnInit {
  private readonly http = inject(HttpClient);

  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly planning = signal<PyrotechnicianPlanningDto[]>([]);
  protected readonly shows = signal<ShowOptionDto[]>([]);
  protected readonly selectedPyroId = signal<string>('all');

  protected showAssignForm = false;
  protected assignPyroId = '';
  protected assignShowId = '';

  private readonly now = new Date();
  protected readonly currentYear = signal(this.now.getFullYear());
  protected readonly currentMonth = signal(this.now.getMonth()); // 0..11

  protected readonly monthLabel = computed(
    () => `${MONTH_NAMES[this.currentMonth()]} ${this.currentYear()}`
  );

  protected readonly days = computed<CalendarDay[]>(() => {
    const year = this.currentYear();
    const month = this.currentMonth();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const today = new Date();
    const result: CalendarDay[] = [];

    for (let d = 1; d <= totalDays; d++) {
      const date = new Date(year, month, d);
      const dow = date.getDay();
      result.push({
        day: d,
        weekday: WEEKDAY_INITIALS[dow],
        isWeekend: dow === 0 || dow === 6,
        isToday:
          today.getFullYear() === year &&
          today.getMonth() === month &&
          today.getDate() === d,
      });
    }
    return result;
  });

  protected readonly visiblePlanning = computed(() => {
    const filter = this.selectedPyroId();
    const list = this.planning();
    if (filter === 'all') return list;
    const id = Number(filter);
    return list.filter((p) => p.pyrotechnicianId === id);
  });

  protected readonly monthAssignments = computed<FlattenedAssignment[]>(() => {
    const rows: FlattenedAssignment[] = [];
    for (const p of this.visiblePlanning()) {
      for (const s of p.slots || []) {
        rows.push({
          pyrotechnicianId: p.pyrotechnicianId,
          pyrotechnicianName: p.pyrotechnicianName || `Artificier #${p.pyrotechnicianId}`,
          slot: s,
        });
      }
    }
    return rows.sort((a, b) => {
      const da = a.slot.startDate ? new Date(a.slot.startDate).getTime() : 0;
      const db = b.slot.startDate ? new Date(b.slot.startDate).getTime() : 0;
      return da - db;
    });
  });

  ngOnInit(): void {
    this.loadShows();
    this.loadPlanning();
  }

  private loadShows(): void {
    this.http.get<ShowOptionDto[]>('/Api/Shows').subscribe({
      next: (data) => this.shows.set(data),
      error: () => {
        /* non-blocking: planning grid remains usable */
      },
    });
  }

  protected assignPyrotechnician(): void {
    if (!this.assignPyroId || !this.assignShowId) return;
    this.actionError.set(null);
    this.http
      .post('/Api/Pyrotechnicians/Assignments', {
        showId: Number(this.assignShowId),
        pyrotechnicianId: Number(this.assignPyroId),
      })
      .subscribe({
        next: () => {
          this.assignShowId = '';
          this.showAssignForm = false;
          this.loadPlanning();
        },
        error: (err) => {
          if (err?.status === 409) {
            this.actionError.set('Cet artificier est déjà affecté à ce spectacle.');
          } else {
            this.actionError.set("Erreur lors de l'affectation de l'artificier.");
          }
        },
      });
  }

  protected prevMonth(): void {
    if (this.currentMonth() === 0) {
      this.currentMonth.set(11);
      this.currentYear.update((y) => y - 1);
    } else {
      this.currentMonth.update((m) => m - 1);
    }
    this.loadPlanning();
  }

  protected nextMonth(): void {
    if (this.currentMonth() === 11) {
      this.currentMonth.set(0);
      this.currentYear.update((y) => y + 1);
    } else {
      this.currentMonth.update((m) => m + 1);
    }
    this.loadPlanning();
  }

  protected goToToday(): void {
    const today = new Date();
    this.currentYear.set(today.getFullYear());
    this.currentMonth.set(today.getMonth());
    this.loadPlanning();
  }

  protected loadPlanning(): void {
    this.loading.set(true);
    this.error.set(null);

    const year = this.currentYear();
    const month = this.currentMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(lastDay).padStart(2, '0');

    const params = new HttpParams()
      .set('startDate', `${year}-${mm}-01T00:00:00`)
      .set('endDate', `${year}-${mm}-${dd}T23:59:59`);

    this.http.get<PyrotechnicianPlanningDto[]>('/Api/Pyrotechnicians/Planning', { params }).subscribe({
      next: (data) => {
        this.planning.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Impossible de charger le planning des disponibilités.');
        this.loading.set(false);
      },
    });
  }

  protected getSlotsForDay(pyro: PyrotechnicianPlanningDto, day: number): PlanningSlotDto[] {
    if (!pyro.slots?.length) return [];
    const year = this.currentYear();
    const month = this.currentMonth();
    const dayStart = new Date(year, month, day, 0, 0, 0, 0).getTime();
    const dayEnd = new Date(year, month, day, 23, 59, 59, 999).getTime();

    return pyro.slots.filter((s) => {
      if (!s.startDate) return false;
      const start = new Date(s.startDate).getTime();
      const end = s.endDate ? new Date(s.endDate).getTime() : start;
      return start <= dayEnd && end >= dayStart;
    });
  }

  protected getCellTooltip(pyro: PyrotechnicianPlanningDto, day: number): string {
    const slots = this.getSlotsForDay(pyro, day);
    if (!slots.length) return 'Disponible';
    return slots
      .map((s) => {
        const title = s.title || `Spectacle #${s.showId}`;
        const loc = s.location ? ` — ${s.location}` : '';
        return `${title}${loc}`;
      })
      .join(' | ');
  }

  protected removeAssignment(item: FlattenedAssignment): void {
    const label = item.slot.title || `#${item.slot.showId}`;
    if (!confirm(`Retirer ${item.pyrotechnicianName} du spectacle « ${label} » ?`)) {
      return;
    }
    this.http
      .delete(`/Api/Pyrotechnicians/Assignments/${item.slot.showId}/${item.pyrotechnicianId}`)
      .subscribe({
        next: () => this.loadPlanning(),
        error: () => this.error.set("Erreur lors de la suppression de l'affectation."),
      });
  }
}
