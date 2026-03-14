import { Component, DoCheck, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { SimulationSettings, defaultSettings } from '@core/models';

@Component({
  selector: 'app-controls',
  standalone: false,
  templateUrl: './controls.component.html',
  styleUrls: ['./controls.component.scss'],
})
export class ControlsComponent implements OnInit, DoCheck {
  @Input() isRunning = false;

  @Output() readonly startSim = new EventEmitter<SimulationSettings>();
  @Output() readonly stopSim = new EventEmitter<void>();
  @Output() readonly settingsChange = new EventEmitter<SimulationSettings>();

  settings: SimulationSettings = defaultSettings();
  showAdvanced = false;
  private lastSettingsSignature = '';

  ngOnInit(): void {
    this.emitSettingsChange();
  }

  ngDoCheck(): void {
    const signature = this.settingsSignature();
    if (signature === this.lastSettingsSignature) {
      return;
    }
    this.lastSettingsSignature = signature;
    this.emitSettingsChange();
  }

  get toggleLabel(): string {
    return this.isRunning ? '⏹ Zatrzymaj symulację' : '▶ Uruchom symulację';
  }

  onToggleSimulation(): void {
    if (this.isRunning) {
      this.onStop();
      return;
    }
    this.onStart();
  }

  onStart(): void {
    this.startSim.emit({ ...this.settings });
  }

  onStop(): void {
    this.stopSim.emit();
  }

  reset(): void {
    this.settings = defaultSettings();
  }

  randomize(): void {
    this.settings = {
      ...this.settings,
      simulationDuration: this.randomInt(240, 720),
      regularLanes: this.randomInt(2, 7),
      selfServiceLanes: this.randomInt(1, 7),
      replaySpeedFactor: this.randomFloat(0.25, 3.0, 2),
      randomSeed: this.randomInt(1, 999_999),
      probCashRegisterFailure: this.randomFloat(0.2, 4, 1),
      probScanFailure: this.randomFloat(2, 12, 1),
      probAlcoholApproval: this.randomFloat(5, 25, 0),
      probBreadCode: this.randomFloat(3, 18, 0),
      probNoChange: this.randomFloat(0.5, 6, 1),
      probTerminalFailure: this.randomFloat(0.1, 2.5, 1),
      probPriceCheck: this.randomFloat(1, 8, 0),
      probEmployeeAssistance: this.randomFloat(2, 12, 0),
    };
  }

  private randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  private randomFloat(min: number, max: number, decimals: number): number {
    const factor = 10 ** decimals;
    const value = min + Math.random() * (max - min);
    return Math.round(value * factor) / factor;
  }

  private emitSettingsChange(): void {
    this.settingsChange.emit({ ...this.settings });
  }

  private settingsSignature(): string {
    return JSON.stringify(this.settings);
  }
}
