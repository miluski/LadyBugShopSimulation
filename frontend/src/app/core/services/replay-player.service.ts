import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { StateSnapshot } from '@core/models';
import { BehaviorSubject, Observable, Subject, tap } from 'rxjs';
import { SimulationApiService } from './simulation-api.service';

@Injectable({ providedIn: 'root' })
export class ReplayPlayerService {
  private readonly minSyntheticStepMin = 0.045;
  private readonly minRenderFrameDelayMs = 220;
  private readonly startupWarmupFrames = 36;
  private readonly startupMinRenderDelayMs = 420;
  private playbackSpeed = 1;
  private snapshots: StateSnapshot[] = [];
  private frameIndex = 0;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private transitionStartedAtMs = 0;
  private transitionSimDeltaMin = 0;
  private transitionSpeed = 1;
  private transitionPlannedDelayMs = 0;

  readonly currentFrame$ = new Subject<StateSnapshot>();
  readonly isPlaying$ = new BehaviorSubject<boolean>(false);
  readonly progress$ = new BehaviorSubject<number>(0);

  constructor(
    private readonly http: HttpClient,
    private readonly api: SimulationApiService
  ) {}

  load(): Observable<StateSnapshot[]> {
    return this.http.get<StateSnapshot[]>(this.api.getReplayUrl()).pipe(
      tap((data) => {
        this.snapshots = this.reduceFrames(data);
        this.frameIndex = 0;
        this.clearTransitionState();
        this.progress$.next(0);
      })
    );
  }

  play(speedFactor = 1): void {
    if (this.isPlaying$.value || !this.snapshots.length) return;
    this.playbackSpeed = speedFactor;
    this.isPlaying$.next(true);
    this.scheduleNext();
  }

  setSpeed(speedFactor: number): void {
    if (!Number.isFinite(speedFactor)) {
      return;
    }
    this.playbackSpeed = Math.max(0.1, speedFactor);
    if (!this.isPlaying$.value || this.timerId === null) {
      return;
    }
    clearTimeout(this.timerId);
    this.timerId = null;
    const remainingSimMin = this.remainingSimMinutes();
    this.scheduleTransition(remainingSimMin);
  }

  pause(): void {
    this.isPlaying$.next(false);
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.clearTransitionState();
  }

  reset(): void {
    this.pause();
    this.frameIndex = 0;
    this.progress$.next(0);
  }

  private scheduleNext(): void {
    if (!this.isPlaying$.value || this.frameIndex >= this.snapshots.length) {
      this.isPlaying$.next(false);
      this.clearTransitionState();
      return;
    }
    const snap = this.snapshots[this.frameIndex];
    const next = this.snapshots[this.frameIndex + 1];

    this.currentFrame$.next(snap);
    this.progress$.next((this.frameIndex + 1) / this.snapshots.length);
    this.frameIndex++;

    if (!next) {
      this.isPlaying$.next(false);
      this.timerId = null;
      this.clearTransitionState();
      return;
    }

    const simDeltaMin = Math.max(0, next.simTime - snap.simTime);
    this.scheduleTransition(simDeltaMin);
  }

  private scheduleTransition(simDeltaMin: number): void {
    if (!this.isPlaying$.value) {
      return;
    }
    const speed = Math.max(0.1, this.playbackSpeed);
    const effectiveSimDeltaMin = simDeltaMin <= 0 ? this.minSyntheticStepMin : simDeltaMin;
    const simDelayMs = (effectiveSimDeltaMin / speed) * 1000;
    const renderFloorMs = this.minRenderFrameDelayMs / speed;
    const startupFloorMs =
      this.frameIndex <= this.startupWarmupFrames ? this.startupMinRenderDelayMs / speed : 0;
    const delayMs = Math.max(1, simDelayMs, renderFloorMs, startupFloorMs);
    this.transitionStartedAtMs = this.nowMs();
    this.transitionSimDeltaMin = effectiveSimDeltaMin;
    this.transitionSpeed = speed;
    this.transitionPlannedDelayMs = delayMs;
    this.timerId = setTimeout(() => {
      this.timerId = null;
      this.clearTransitionState();
      this.scheduleNext();
    }, delayMs);
  }

  private reduceFrames(frames: StateSnapshot[]): StateSnapshot[] {
    return frames;
  }

  private remainingSimMinutes(): number {
    if (this.transitionSimDeltaMin <= 0 || this.transitionPlannedDelayMs <= 0) {
      return 0;
    }
    const elapsedMs = Math.max(0, this.nowMs() - this.transitionStartedAtMs);
    const remainingRatio = Math.max(0, 1 - elapsedMs / this.transitionPlannedDelayMs);
    return this.transitionSimDeltaMin * remainingRatio;
  }

  private clearTransitionState(): void {
    this.transitionStartedAtMs = 0;
    this.transitionSimDeltaMin = 0;
    this.transitionSpeed = 1;
    this.transitionPlannedDelayMs = 0;
  }

  private nowMs(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }
}
