import { ChangeDetectorRef, Component, NgZone, OnDestroy, OnInit } from '@angular/core';
import {
  defaultSettings,
  LogEntry,
  SimulationPhase,
  SimulationResult,
  SimulationSettings,
  StateSnapshot,
} from '@core/models';
import { ReplayPlayerService, SimulationApiService } from '@core/services';
import { catchError, filter, interval, of, startWith, Subscription, switchMap, take } from 'rxjs';

@Component({
  selector: 'app-simulation-dashboard',
  standalone: false,
  templateUrl: './simulation-dashboard.component.html',
  styleUrls: ['./simulation-dashboard.component.scss'],
})
export class SimulationDashboardComponent implements OnInit, OnDestroy {
  private readonly uiRefreshMs = 80;
  readonly replaySpeedOptions = [0.25, 0.5, 1.0, 1.25, 1.5, 2.0, 3.0];
  phase: SimulationPhase = 'IDLE';
  result: SimulationResult | null = null;
  logEntries: LogEntry[] = [];
  snapshot: StateSnapshot | null = null;
  replayProgress = 0;
  frameCounter = 0;
  replaySpeedFactor = 1;
  previewSettings: SimulationSettings = defaultSettings();

  private readonly logKeys = new Set<string>();
  private readonly subs: Subscription[] = [];
  private pollingSub: Subscription | null = null;
  private liveSub: Subscription | null = null;
  private uiRefreshSub: Subscription | null = null;
  private replayCompletedHandled = false;

  constructor(
    private readonly api: SimulationApiService,
    private readonly replay: ReplayPlayerService,
    private readonly ngZone: NgZone,
    private readonly cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.subs.push(
      this.replay.currentFrame$.subscribe((snap) => this.runInZone(() => this.onSnapshot(snap))),
      this.replay.progress$.subscribe((value) =>
        this.runInZone(() => {
          this.replayProgress = value;
          if (value >= 0.999 && this.phase === 'REPLAYING') {
            this.onReplayFinished();
          }
        })
      ),
      this.replay.isPlaying$.subscribe((playing) => {
        this.runInZone(() => {
          if (!playing && this.phase === 'REPLAYING') {
            this.onReplayFinished();
          }
        });
      })
    );
  }

  ngOnDestroy(): void {
    this.subs.forEach((s) => s.unsubscribe());
    this.stopUiRefresh();
    this.pollingSub?.unsubscribe();
    this.liveSub?.unsubscribe();
    this.replay.pause();
  }

  onStart(settings: SimulationSettings): void {
    this.resetPresentation();
    this.previewSettings = { ...settings };
    this.replaySpeedFactor = this.normalizeReplaySpeed(settings.replaySpeedFactor);
    this.phase = 'COMPUTING';
    this.pollingSub?.unsubscribe();
    this.liveSub?.unsubscribe();
    this.result = null;
    this.api.start(settings).subscribe({
      next: () => {
        this.runInZone(() => {
          this.startUiRefresh();
          this.startLivePreview();
          this.awaitReplayAndPlay(this.replaySpeedFactor);
        });
      },
      error: () => this.runInZone(() => (this.phase = 'IDLE')),
    });
  }

  onStop(): void {
    this.api.stop().subscribe();
    this.stopUiRefresh();
    this.pollingSub?.unsubscribe();
    this.liveSub?.unsubscribe();
    this.replay.pause();
    this.phase = 'IDLE';
  }

  onSettingsChange(settings: SimulationSettings): void {
    this.previewSettings = { ...settings };
    if (this.phase === 'IDLE') {
      this.snapshot = null;
    }
  }

  private startLivePreview(): void {
    this.liveSub = interval(120)
      .pipe(
        startWith(0),
        switchMap(() => this.api.liveSnapshot().pipe(catchError(() => of(null))))
      )
      .subscribe({
        next: (snapshot) => {
          this.runInZone(() => {
            if (snapshot) {
              this.onSnapshot(snapshot);
            }
          });
        },
      });
  }

  private awaitReplayAndPlay(speedFactor: number): void {
    this.pollingSub = interval(500)
      .pipe(
        startWith(0),
        switchMap(() =>
          this.api.status().pipe(catchError(() => of({ running: true, hasResult: false })))
        ),
        filter((status) => !status.running && status.hasResult),
        take(1)
      )
      .subscribe({
        next: () => this.runInZone(() => this.startReplay(speedFactor)),
      });
  }

  private startReplay(speedFactor: number): void {
    this.liveSub?.unsubscribe();
    this.replaySpeedFactor = this.normalizeReplaySpeed(speedFactor);
    this.replayCompletedHandled = false;
    this.phase = 'REPLAYING';
    this.replay.load().subscribe({
      next: () => this.runInZone(() => this.replay.play(this.replaySpeedFactor)),
      error: () => this.runInZone(() => (this.phase = 'IDLE')),
    });
  }

  onReplaySpeedChange(speed: number): void {
    this.replaySpeedFactor = this.normalizeReplaySpeed(speed);
    this.replay.setSpeed(this.replaySpeedFactor);
  }

  private normalizeReplaySpeed(value: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      return 1;
    }
    return Math.max(0.25, Math.min(3.0, +parsed.toFixed(2)));
  }

  private onReplayFinished(): void {
    if (this.replayCompletedHandled) {
      return;
    }
    this.replayCompletedHandled = true;
    this.phase = 'COMPLETED';
    this.stopUiRefresh();
    this.fetchResultUntilAvailable();
  }

  private fetchResultUntilAvailable(): void {
    this.pollingSub?.unsubscribe();
    this.pollingSub = interval(400)
      .pipe(
        startWith(0),
        switchMap(() => this.api.getResult().pipe(catchError(() => of(null)))),
        filter((res): res is SimulationResult => res !== null),
        take(1)
      )
      .subscribe({
        next: (res) =>
          this.runInZone(() => {
            this.result = res;
            this.cdr.detectChanges();
          }),
      });
  }

  private runInZone(action: () => void): void {
    this.ngZone.run(action);
  }

  private startUiRefresh(): void {
    this.stopUiRefresh();
    this.uiRefreshSub = interval(this.uiRefreshMs).subscribe(() => {
      this.runInZone(() => this.cdr.detectChanges());
    });
  }

  private stopUiRefresh(): void {
    this.uiRefreshSub?.unsubscribe();
    this.uiRefreshSub = null;
  }

  private resetPresentation(): void {
    this.replay.reset();
    this.snapshot = null;
    this.logEntries = [];
    this.logKeys.clear();
    this.replayProgress = 0;
    this.frameCounter = 0;
    this.replayCompletedHandled = false;
  }

  private onSnapshot(snap: StateSnapshot): void {
    this.snapshot = snap;
    this.frameCounter += 1;
    this.appendNewLogs(snap.newLogs ?? []);
  }

  private appendNewLogs(entries: LogEntry[]): void {
    for (const entry of entries) {
      const key = `${entry.simTimeFormatted}|${entry.eventType}|${entry.message}`;
      if (this.logKeys.has(key)) {
        continue;
      }
      this.logKeys.add(key);
      this.logEntries.push(entry);
    }
  }

  get isComputing(): boolean {
    return this.phase === 'COMPUTING';
  }

  get isRunning(): boolean {
    return this.phase === 'COMPUTING' || this.phase === 'REPLAYING';
  }

  get isReplaying(): boolean {
    return this.phase === 'REPLAYING';
  }
  get isCompleted(): boolean {
    return this.phase === 'COMPLETED';
  }

  get replayPercent(): number {
    return Math.round(this.replayProgress * 100);
  }
}
