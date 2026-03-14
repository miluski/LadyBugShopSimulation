import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { SimulationResult, SimulationSettings, StateSnapshot } from '@core/models';
import { Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class SimulationApiService {
  private readonly apiHost = globalThis.location.port === '4200' ? 'http://localhost:8080' : '';
  private readonly base = `${this.apiHost}/api/simulation`;

  constructor(private readonly http: HttpClient) {}

  start(settings: SimulationSettings): Observable<{ status: string; message: string }> {
    return this.http.post<{ status: string; message: string }>(`${this.base}/start`, settings);
  }

  stop(): Observable<{ status: string; message: string }> {
    return this.http.post<{ status: string; message: string }>(`${this.base}/stop`, {});
  }

  status(): Observable<{ running: boolean; hasResult: boolean }> {
    return this.http.get<{ running: boolean; hasResult: boolean }>(`${this.base}/status`);
  }

  liveSnapshot(): Observable<StateSnapshot | null> {
    return this.http.get<StateSnapshot | null>(`${this.base}/live`);
  }

  getResult(): Observable<SimulationResult> {
    return this.http.get<SimulationResult>(`${this.base}/result`);
  }

  getReplayUrl(): string {
    return `${this.base}/replay`;
  }
}
