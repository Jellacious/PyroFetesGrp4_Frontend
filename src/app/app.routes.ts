import { Routes } from '@angular/router';
import { CustomerDetailComponent } from './pages/customer-detail/customer-detail';
import { CustomersComponent } from './pages/customers/customers';
import { DashboardComponent } from './pages/dashboard/dashboard';
import { PlanningComponent } from './pages/planning/planning';
import { ProviderDetailComponent } from './pages/provider-detail/provider-detail';
import { ProvidersComponent } from './pages/providers/providers';
import { PyrotechnicianDetailComponent } from './pages/pyrotechnician-detail/pyrotechnician-detail';
import { PyrotechniciansComponent } from './pages/pyrotechnicians/pyrotechnicians';
import { ReportingComponent } from './pages/reporting/reporting';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', component: DashboardComponent },
  { path: 'customers', component: CustomersComponent },
  { path: 'customers/:id', component: CustomerDetailComponent },
  { path: 'reporting', component: ReportingComponent },
  { path: 'providers', component: ProvidersComponent },
  { path: 'providers/:id', component: ProviderDetailComponent },
  { path: 'pyrotechnicians', component: PyrotechniciansComponent },
  { path: 'pyrotechnicians/:id', component: PyrotechnicianDetailComponent },
  { path: 'planning', component: PlanningComponent },
  { path: '**', redirectTo: 'dashboard' },
];
