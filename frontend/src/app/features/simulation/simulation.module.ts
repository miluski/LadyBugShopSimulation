import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BaseChartDirective, provideCharts, withDefaultRegisterables } from 'ng2-charts';

import { AnimatedStoreComponent } from './components/animated-store/animated-store.component';
import { ControlsComponent } from './components/controls/controls.component';
import { EventLogComponent } from './components/event-log/event-log.component';
import { SimulationDashboardComponent } from './components/simulation-dashboard/simulation-dashboard.component';
import { StatisticsComponent } from './components/statistics/statistics.component';

@NgModule({
  declarations: [
    SimulationDashboardComponent,
    AnimatedStoreComponent,
    ControlsComponent,
    EventLogComponent,
    StatisticsComponent,
  ],
  imports: [CommonModule, FormsModule, BaseChartDirective],
  providers: [provideCharts(withDefaultRegisterables())],
  exports: [SimulationDashboardComponent],
})
export class SimulationModule {}
