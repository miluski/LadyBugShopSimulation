import { Component, Input, OnChanges } from '@angular/core';
import { SimulationResult } from '@core/models';
import { ChartConfiguration, ChartData } from 'chart.js';

type WaitScaleMode = 'auto' | 'fine';

@Component({
  selector: 'app-statistics',
  standalone: false,
  templateUrl: './statistics.component.html',
  styleUrls: ['./statistics.component.scss'],
})
export class StatisticsComponent implements OnChanges {
  @Input() result: SimulationResult | null = null;
  waitScaleMode: WaitScaleMode = 'auto';

  waitHistogramData: ChartData<'bar'> = { labels: [], datasets: [] };
  waitHistogramOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    plugins: {
      legend: { display: false },
      title: { display: true, text: 'Rozkład czasu oczekiwania (min)' },
    },
    scales: {
      x: { title: { display: true, text: 'Przedział czasu (min)' } },
      y: { beginAtZero: true, title: { display: true, text: 'Liczba klientów' } },
    },
  };

  throughputData: ChartData<'line'> = { labels: [], datasets: [] };
  throughputOptions: ChartConfiguration<'line'>['options'] = {
    responsive: true,
    plugins: {
      legend: { display: false },
      title: { display: true, text: 'Przepustowość (klientów / 30 min)' },
    },
    scales: { y: { title: { display: true, text: 'Klientów' } } },
  };

  disruptionData: ChartData<'doughnut'> = { labels: [], datasets: [] };
  disruptionOptions: ChartConfiguration<'doughnut'>['options'] = {
    responsive: true,
    plugins: { legend: { position: 'right' }, title: { display: true, text: 'Typy zakłóceń' } },
  };

  utilizationData: ChartData<'bar'> = { labels: [], datasets: [] };
  utilizationOptions: ChartConfiguration<'bar'>['options'] = {
    responsive: true,
    indexAxis: 'y' as const,
    plugins: {
      legend: { display: false },
      title: { display: true, text: 'Wykorzystanie stanowisk (%)' },
    },
    scales: { x: { min: 0, max: 100 } },
  };

  ngOnChanges(): void {
    if (!this.result) return;
    this.buildWaitHistogram();
    this.buildThroughput();
    this.buildDisruptions();
    this.buildUtilization();
  }

  setWaitScale(mode: WaitScaleMode): void {
    if (this.waitScaleMode === mode) {
      return;
    }
    this.waitScaleMode = mode;
    if (this.result) {
      this.buildWaitHistogram();
    }
  }

  private buildWaitHistogram(): void {
    const bucketSizeMin = this.waitScaleMode === 'fine' ? 1 : 2;
    const waits = this.result!.allWaitTimes ?? [];
    const hist = waits.length
      ? this.buildHistogramFromWaits(waits, bucketSizeMin)
      : this.result!.waitTimeHistogram;
    const maxWait = this.result!.maxWaitTimeMin;
    const maxBucket = Math.min(hist.length, Math.max(1, Math.ceil(maxWait / bucketSizeMin)));
    const visible = hist.slice(0, maxBucket);
    this.waitHistogramData = {
      labels: visible.map((_, index) => `${index * bucketSizeMin}–${(index + 1) * bucketSizeMin}`),
      datasets: [{ data: visible, backgroundColor: '#3b82f6', borderRadius: 4 }],
    };
  }

  private buildHistogramFromWaits(waits: number[], bucketSizeMin: number): number[] {
    const maxWait = Math.max(...waits, 0);
    const buckets = Math.max(1, Math.ceil(maxWait / bucketSizeMin));
    const hist = new Array<number>(buckets).fill(0);
    waits.forEach((wait) => {
      const index = Math.min(buckets - 1, Math.floor(wait / bucketSizeMin));
      hist[index] += 1;
    });
    return hist;
  }

  private buildThroughput(): void {
    const seg = this.result!.throughputPerSegment;
    const labels = seg.map(
      (_, i) =>
        `${String(8 + Math.floor((i * 30) / 60)).padStart(2, '0')}:${String((i * 30) % 60).padStart(2, '0')}`
    );
    this.throughputData = {
      labels,
      datasets: [
        {
          data: seg,
          borderColor: '#22c55e',
          backgroundColor: 'rgba(34,197,94,0.15)',
          fill: true,
          tension: 0.4,
        },
      ],
    };
  }

  private buildDisruptions(): void {
    const d = this.result!.disruptionCounts;
    const labels = Object.keys(d).filter((k) => d[k] > 0);
    const colors = [
      '#ef4444',
      '#f97316',
      '#eab308',
      '#22c55e',
      '#3b82f6',
      '#8b5cf6',
      '#ec4899',
      '#06b6d4',
    ];
    this.disruptionData = {
      labels,
      datasets: [
        { data: labels.map((k) => d[k]), backgroundColor: colors.slice(0, labels.length) },
      ],
    };
  }

  private buildUtilization(): void {
    const stats = this.result!.laneStats;
    this.utilizationData = {
      labels: stats.map((s) => s.name),
      datasets: [
        {
          data: stats.map((s) => +(s.utilization * 100).toFixed(1)),
          backgroundColor: stats.map((s) => (s.type === 'REGULAR' ? '#3b82f6' : '#8b5cf6')),
          borderRadius: 4,
        },
      ],
    };
  }
}
