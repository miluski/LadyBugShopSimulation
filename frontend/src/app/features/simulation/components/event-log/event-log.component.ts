import { AfterViewChecked, Component, ElementRef, Input, ViewChild } from '@angular/core';
import { LogEntry } from '@core/models';

@Component({
  selector: 'app-event-log',
  standalone: false,
  templateUrl: './event-log.component.html',
  styleUrls: ['./event-log.component.scss'],
})
export class EventLogComponent implements AfterViewChecked {
  @Input() entries: LogEntry[] = [];
  @ViewChild('logContainer') private readonly logContainer!: ElementRef<HTMLDivElement>;

  private autoScroll = true;
  private lastEntriesCount = 0;

  ngAfterViewChecked(): void {
    if (!this.autoScroll) {
      this.lastEntriesCount = this.entries.length;
      return;
    }
    if (this.entries.length !== this.lastEntriesCount) {
      this.scrollToBottom();
    }
    this.lastEntriesCount = this.entries.length;
  }

  private scrollToBottom(): void {
    try {
      const el = this.logContainer?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    } catch {
      return;
    }
  }

  onScroll(event: Event): void {
    const el = event.target as HTMLElement;
    this.autoScroll = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
  }

  clear(): void {
    this.entries.length = 0;
    this.lastEntriesCount = 0;
  }

  severityClass(s: string): string {
    return (
      ({ INFO: 'log-info', WARN: 'log-warn', ERROR: 'log-error' } as Record<string, string>)[s] ??
      'log-info'
    );
  }

  severityIcon(s: string): string {
    return ({ INFO: '●', WARN: '⚠', ERROR: '✖' } as Record<string, string>)[s] ?? '●';
  }
}
