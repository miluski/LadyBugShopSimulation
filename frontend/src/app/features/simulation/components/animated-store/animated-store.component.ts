import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { CustomerAnimationState, LaneSnapshot, StateSnapshot } from '@core/models';

interface PositionedCustomer {
  id: string;
  state: CustomerAnimationState;
  visualStatus: string;
  stageLabel: string;
  x: number;
  y: number;
}

interface PositionedWorker {
  id: string;
  label: string;
  emoji: string;
  x: number;
  y: number;
}

@Component({
  selector: 'app-animated-store',
  standalone: false,
  templateUrl: './animated-store.component.html',
  styleUrls: ['./animated-store.component.scss'],
})
export class AnimatedStoreComponent implements OnChanges {
  @Input() snapshot: StateSnapshot | null = null;
  @Input() regularLanePreviewCount = 3;
  @Input() selfServiceLanePreviewCount = 3;

  customers: PositionedCustomer[] = [];
  workers: PositionedWorker[] = [];
  readonly aisleLabels = ['Nabiał', 'Warzywa', 'Pieczywo', 'Napoje'];
  readonly aisleProducts = [
    ['🥛', '🧈', '🧀', '🥚', '🍦', '🥣'],
    ['🥬', '🥕', '🍅', '🥒', '🥔', '🧅'],
    ['🍞', '🥖', '🥐', '🧁', '🍪', '🥨'],
    ['🥤', '🧃', '💧', '☕', '🫖', '🍹'],
  ];

  private readonly laneMinPercent = 16;
  private readonly laneMaxPercent = 84;
  private readonly phaseDurationMultiplier = 2.2;
  private readonly minVisiblePhaseMin = 1.0;
  private readonly shoppingPickBoost = 1.3;
  private currentSimTime = 0;
  private readonly knownCustomerIds = new Set<string>();
  private readonly visualStateByCustomer = new Map<
    string,
    { phase: string; untilSimTime: number }
  >();

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['snapshot']) {
      return;
    }
    const currentSnapshot = changes['snapshot'].currentValue as StateSnapshot | null;
    if (!currentSnapshot) {
      this.customers = [];
      return;
    }
    this.applySnapshot(currentSnapshot);
  }

  private applySnapshot(snap: StateSnapshot): void {
    this.currentSimTime = snap.simTime;
    this.snapshot = snap;
    const tracked = Object.values(snap.customerPositions ?? {});
    const states = tracked.length ? tracked : this.fallbackStates(snap);
    this.pruneVisualStates(states);
    this.customers = states.map((cs) => this.toPositioned(cs, snap));
    states.forEach((state) => this.knownCustomerIds.add(state.customerId));
    this.workers = this.buildWorkers(snap);
  }

  private fallbackStates(snap: StateSnapshot): CustomerAnimationState[] {
    const generated: CustomerAnimationState[] = [];
    for (const lane of snap.lanes) {
      if (lane.currentCustomerId) {
        generated.push(
          this.stateFrom(
            lane.currentCustomerId,
            lane.id,
            'BEING_SERVED',
            0,
            lane.currentCustomerItems
          )
        );
      }
      lane.queueCustomerIds.forEach((customerId, index) => {
        generated.push(this.stateFrom(customerId, lane.id, 'IN_QUEUE', index, 1));
      });
    }
    return generated;
  }

  private stateFrom(
    customerId: string,
    laneId: string,
    status: CustomerAnimationState['status'],
    queueIndex: number,
    itemCount: number
  ): CustomerAnimationState {
    return { customerId, laneId, status, queueIndex, itemCount };
  }

  private toPositioned(cs: CustomerAnimationState, snap: StateSnapshot): PositionedCustomer {
    const lane = snap.lanes.find((item) => item.id === cs.laneId) ?? null;
    const laneX = this.resolveLaneX(lane, snap);
    const visualStatus = this.resolveVisualStatus(
      cs,
      lane?.disruptionLabel ?? null,
      lane?.type ?? null
    );
    return {
      id: cs.customerId,
      state: cs,
      visualStatus,
      stageLabel: this.stageLabel(cs, visualStatus),
      ...this.resolveXY(cs, laneX, lane?.type, visualStatus),
    };
  }

  private stageLabel(cs: CustomerAnimationState, visualStatus: string): string {
    if (this.isShoppingPickPhase(visualStatus)) {
      return this.shoppingPickLabel(cs.itemCount, visualStatus);
    }
    const labels: Record<string, string> = {
      ENTERING: 'wejście',
      ENTERING_TO_AISLE: 'idzie do alejek',
      WALKING_AISLES: 'idzie między alejkami',
      WALKING_AISLES_SECOND: 'przechodzi do kolejnej alejki',
      WALKING_AISLES_THIRD: 'idzie do ostatniej alejki',
      TO_CASHIER_WALKWAY: 'idzie korytarzem do kas',
      TO_CASHIER: 'idzie do kasy',
      IN_QUEUE: 'czeka w kolejce',
      WAITING_ASSISTANCE: 'czeka na pracownika',
      PAYING: 'płaci',
      EXIT_WALKWAY: 'idzie do wyjścia',
      TO_EXIT: 'idzie do wyjścia',
      LEAVING: 'wychodzi',
    };
    return labels[visualStatus] ?? '';
  }

  private isShoppingPickPhase(visualStatus: string): boolean {
    return ['SHOPPING', 'SHOPPING_SECOND', 'SHOPPING_THIRD', 'SHOPPING_FOURTH'].includes(
      visualStatus
    );
  }

  isShoppingVisualStatus(visualStatus: string): boolean {
    return this.isShoppingPickPhase(visualStatus);
  }

  private shoppingPickLabel(itemCount: number, visualStatus: string): string {
    const quantityLabel = this.pickQuantityLabel(itemCount);
    if (visualStatus === 'SHOPPING') return `bierze ${quantityLabel}`;
    if (visualStatus === 'SHOPPING_SECOND') return `bierze kolejne ${quantityLabel}`;
    if (visualStatus === 'SHOPPING_THIRD') return `dobiera ${quantityLabel}`;
    return `kompletuje ${quantityLabel}`;
  }

  private pickQuantityLabel(itemCount: number): string {
    if (itemCount <= 5) return '1–2 produkty';
    if (itemCount <= 12) return '2–3 produkty';
    if (itemCount <= 22) return '3–5 produktów';
    return '4–7 produktów';
  }

  private resolveVisualStatus(
    cs: CustomerAnimationState,
    disruptionLabel: string | null,
    laneType: LaneSnapshot['type'] | null
  ): string {
    const visitCount = this.aisleVisitCount(cs.itemCount, cs.customerId);
    const tempo = this.shoppingTempoMultiplier(cs.itemCount);
    const hasAssignedLane = !!cs.laneId;
    const isNewCustomer = !this.knownCustomerIds.has(cs.customerId);
    const active = this.visualStateByCustomer.get(cs.customerId);
    if (isNewCustomer && cs.status !== 'LEAVING') {
      return this.storeVisualPhase(cs.customerId, 'ENTERING', 1.4);
    }
    if (cs.status === 'LEAVING') {
      if (!active) {
        if (isNewCustomer) {
          return this.storeVisualPhase(cs.customerId, 'PAYING', 1.6);
        }
        return this.storeVisualPhase(cs.customerId, 'EXIT_WALKWAY', 2.2);
      }
      if (
        active.phase === 'TO_CASHIER_WALKWAY' ||
        active.phase === 'TO_CASHIER' ||
        active.phase === 'IN_QUEUE'
      ) {
        return this.storeVisualPhase(cs.customerId, 'PAYING', 1.2);
      }
      if (
        this.isShoppingPipelinePhase(active.phase) ||
        active.phase === 'PAYING' ||
        active.phase === 'WAITING_ASSISTANCE'
      ) {
        return this.storeVisualPhase(cs.customerId, 'EXIT_WALKWAY', 1.2);
      }
      if (active.phase === 'EXIT_WALKWAY' && this.currentSimTime > active.untilSimTime) {
        return this.storeVisualPhase(cs.customerId, 'TO_EXIT', 1.8);
      }
      if (active.phase === 'TO_EXIT' && this.currentSimTime > active.untilSimTime) {
        return this.storeVisualPhase(cs.customerId, 'LEAVING', 1.0);
      }
      if (
        active.phase === 'EXIT_WALKWAY' ||
        active.phase === 'TO_EXIT' ||
        active.phase === 'LEAVING'
      ) {
        if (this.currentSimTime <= active.untilSimTime) return active.phase;
        return this.storeVisualPhase(cs.customerId, 'LEAVING', 1.0);
      }
      return this.storeVisualPhase(cs.customerId, 'LEAVING', 1.0);
    }
    if (cs.status === 'BEING_SERVED') {
      if (active && this.isShoppingPipelinePhase(active.phase)) {
        return this.collapseShoppingToCheckout(cs.customerId, active.phase);
      }
      if (active?.phase === 'TO_CASHIER_WALKWAY') {
        if (this.currentSimTime <= active.untilSimTime) {
          return active.phase;
        }
        return this.storeVisualPhase(cs.customerId, 'TO_CASHIER', 1.3);
      }
      if (active?.phase === 'TO_CASHIER') {
        if (this.currentSimTime <= active.untilSimTime) {
          return active.phase;
        }
      }
      const phase =
        disruptionLabel && laneType === 'SELF_SERVICE' ? 'WAITING_ASSISTANCE' : 'PAYING';
      if (!active || active.phase !== phase) {
        return this.storeVisualPhase(cs.customerId, phase, 1.9);
      }
      if (this.currentSimTime <= active.untilSimTime) {
        return active.phase;
      }
      return this.storeVisualPhase(cs.customerId, phase, 1.3);
    }
    if (cs.status === 'IN_QUEUE' && hasAssignedLane) {
      if (active && this.isShoppingPipelinePhase(active.phase)) {
        return this.collapseShoppingToCheckout(cs.customerId, active.phase);
      }
      if (
        !active ||
        (active.phase !== 'TO_CASHIER' &&
          active.phase !== 'TO_CASHIER_WALKWAY' &&
          active.phase !== 'IN_QUEUE' &&
          active.phase !== 'WAITING_ASSISTANCE' &&
          active.phase !== 'PAYING')
      ) {
        return this.storeVisualPhase(cs.customerId, 'TO_CASHIER_WALKWAY', 2.6);
      }
      if (active.phase === 'TO_CASHIER_WALKWAY' && this.currentSimTime > active.untilSimTime) {
        return this.storeVisualPhase(cs.customerId, 'TO_CASHIER', 1.8);
      }
      if (active.phase === 'TO_CASHIER' && this.currentSimTime > active.untilSimTime) {
        return this.storeVisualPhase(cs.customerId, 'IN_QUEUE', 0);
      }
      if (active.phase === 'IN_QUEUE') {
        return 'IN_QUEUE';
      }
      if (active.phase === 'WAITING_ASSISTANCE' || active.phase === 'PAYING') {
        if (this.currentSimTime <= active.untilSimTime) {
          return active.phase;
        }
        return this.storeVisualPhase(cs.customerId, 'IN_QUEUE', 0);
      }
    }
    if (!active) {
      if (cs.status === 'ENTERING') return this.storeVisualPhase(cs.customerId, 'ENTERING', 1.2);
      return this.storeVisualPhase(
        cs.customerId,
        'SHOPPING',
        (7 + visitCount * 2) * tempo * this.shoppingPickBoost
      );
    }
    if (active.phase === 'ENTERING' && this.currentSimTime > active.untilSimTime) {
      return this.storeVisualPhase(cs.customerId, 'ENTERING_TO_AISLE', 2.8);
    }
    if (active.phase === 'ENTERING_TO_AISLE' && this.currentSimTime > active.untilSimTime) {
      return this.storeVisualPhase(
        cs.customerId,
        'SHOPPING',
        (7 + visitCount * 2) * tempo * this.shoppingPickBoost
      );
    }
    if (active.phase === 'SHOPPING' && this.currentSimTime > active.untilSimTime) {
      return this.storeVisualPhase(cs.customerId, 'WALKING_AISLES', 4.8 * tempo);
    }
    if (active.phase === 'WALKING_AISLES' && this.currentSimTime > active.untilSimTime) {
      if (visitCount === 1) {
        if (!hasAssignedLane) {
          return this.storeVisualPhase(cs.customerId, 'WALKING_AISLES', 2.2 * tempo);
        }
        return this.storeVisualPhase(cs.customerId, 'TO_CASHIER_WALKWAY', 4.8 * tempo);
      }
      return this.storeVisualPhase(
        cs.customerId,
        'SHOPPING_SECOND',
        (6.8 + visitCount * 1.8) * tempo * this.shoppingPickBoost
      );
    }
    if (active.phase === 'SHOPPING_SECOND' && this.currentSimTime > active.untilSimTime) {
      return this.storeVisualPhase(cs.customerId, 'WALKING_AISLES_SECOND', 4.2 * tempo);
    }
    if (active.phase === 'WALKING_AISLES_SECOND' && this.currentSimTime > active.untilSimTime) {
      if (visitCount === 2) {
        if (!hasAssignedLane) {
          return this.storeVisualPhase(cs.customerId, 'WALKING_AISLES_SECOND', 2.2 * tempo);
        }
        return this.storeVisualPhase(cs.customerId, 'TO_CASHIER_WALKWAY', 4.8 * tempo);
      }
      return this.storeVisualPhase(
        cs.customerId,
        'SHOPPING_THIRD',
        (6.2 + visitCount * 1.6) * tempo * this.shoppingPickBoost
      );
    }
    if (active.phase === 'SHOPPING_THIRD' && this.currentSimTime > active.untilSimTime) {
      return this.storeVisualPhase(cs.customerId, 'WALKING_AISLES_THIRD', 3.8 * tempo);
    }
    if (active.phase === 'WALKING_AISLES_THIRD' && this.currentSimTime > active.untilSimTime) {
      if (visitCount === 3) {
        if (!hasAssignedLane) {
          return this.storeVisualPhase(cs.customerId, 'WALKING_AISLES_THIRD', 2.2 * tempo);
        }
        return this.storeVisualPhase(cs.customerId, 'TO_CASHIER_WALKWAY', 4.8 * tempo);
      }
      return this.storeVisualPhase(
        cs.customerId,
        'SHOPPING_FOURTH',
        4.8 * tempo * this.shoppingPickBoost
      );
    }
    if (active.phase === 'SHOPPING_FOURTH' && this.currentSimTime > active.untilSimTime) {
      if (!hasAssignedLane) {
        return this.storeVisualPhase(
          cs.customerId,
          'SHOPPING_FOURTH',
          2.4 * tempo * this.shoppingPickBoost
        );
      }
      return this.storeVisualPhase(cs.customerId, 'TO_CASHIER_WALKWAY', 4.8 * tempo);
    }
    if (active.phase === 'TO_CASHIER_WALKWAY' && this.currentSimTime > active.untilSimTime) {
      return this.storeVisualPhase(cs.customerId, 'TO_CASHIER', 1.8);
    }
    if (active.phase === 'TO_CASHIER' && this.currentSimTime > active.untilSimTime) {
      return this.storeVisualPhase(cs.customerId, 'IN_QUEUE', 0);
    }
    if (active.phase === 'IN_QUEUE') return 'IN_QUEUE';
    if (this.currentSimTime <= active.untilSimTime) return active.phase;
    return this.storeVisualPhase(cs.customerId, 'IN_QUEUE', 0);
  }

  private storeVisualPhase(customerId: string, phase: string, holdSimMinutes: number): string {
    const effectiveHoldSimMinutes =
      holdSimMinutes <= 0
        ? 0
        : Math.max(this.minVisiblePhaseMin, holdSimMinutes * this.phaseDurationMultiplier);
    this.visualStateByCustomer.set(customerId, {
      phase,
      untilSimTime: this.currentSimTime + effectiveHoldSimMinutes,
    });
    return phase;
  }

  private pruneVisualStates(states: CustomerAnimationState[]): void {
    const activeIds = new Set(states.map((state) => state.customerId));
    Array.from(this.visualStateByCustomer.keys())
      .filter((id) => !activeIds.has(id))
      .forEach((id) => this.visualStateByCustomer.delete(id));
  }

  private buildWorkers(snap: StateSnapshot): PositionedWorker[] {
    const helpers = this.customers
      .filter((customer) => customer.visualStatus === 'WAITING_ASSISTANCE')
      .map((customer) => ({
        id: `assist-${customer.id}`,
        label: 'pomoc',
        emoji: '🧑‍💼',
        x: customer.x + 2.8,
        y: customer.y - 1.4,
      }));
    return helpers;
  }

  private resolveLaneX(lane: LaneSnapshot | null, snap: StateSnapshot): number {
    if (!lane) {
      return 8;
    }
    const grouped = snap.lanes.filter((item) => item.type === lane.type);
    const laneIndex = grouped.findIndex((item) => item.id === lane.id);
    if (laneIndex < 0) {
      return 50;
    }
    return this.laneCenterPercent(laneIndex, grouped.length);
  }

  private isShoppingPipelinePhase(phase: string): boolean {
    return [
      'ENTERING',
      'ENTERING_TO_AISLE',
      'SHOPPING',
      'WALKING_AISLES',
      'SHOPPING_SECOND',
      'WALKING_AISLES_SECOND',
      'SHOPPING_THIRD',
      'WALKING_AISLES_THIRD',
      'SHOPPING_FOURTH',
    ].includes(phase);
  }

  private collapseShoppingToCheckout(customerId: string, phase: string): string {
    if (phase === 'ENTERING' || phase === 'ENTERING_TO_AISLE') {
      return this.storeVisualPhase(customerId, 'SHOPPING', 0.9);
    }
    if (this.isShoppingPickPhase(phase)) {
      const active = this.visualStateByCustomer.get(customerId);
      if (active && this.currentSimTime <= active.untilSimTime) {
        return active.phase;
      }
      return this.storeVisualPhase(customerId, 'WALKING_AISLES', 0.8);
    }
    if (phase === 'WALKING_AISLES' || phase === 'WALKING_AISLES_SECOND') {
      return this.storeVisualPhase(customerId, 'WALKING_AISLES_THIRD', 0.7);
    }
    return this.storeVisualPhase(customerId, 'TO_CASHIER_WALKWAY', 0.9);
  }

  private advanceShoppingPipeline(
    customerId: string,
    phase: string,
    visitCount: number,
    tempo: number,
    hasAssignedLane: boolean
  ): string {
    if (phase === 'ENTERING') return this.storeVisualPhase(customerId, 'ENTERING_TO_AISLE', 2.8);
    if (phase === 'ENTERING_TO_AISLE') {
      return this.storeVisualPhase(
        customerId,
        'SHOPPING',
        (7 + visitCount * 2) * tempo * this.shoppingPickBoost
      );
    }
    if (phase === 'SHOPPING')
      return this.storeVisualPhase(customerId, 'WALKING_AISLES', 4.8 * tempo);
    if (phase === 'WALKING_AISLES') {
      if (visitCount === 1 && !hasAssignedLane)
        return this.storeVisualPhase(customerId, phase, 2.2 * tempo);
      if (visitCount === 1)
        return this.storeVisualPhase(customerId, 'TO_CASHIER_WALKWAY', 4.8 * tempo);
      return this.storeVisualPhase(
        customerId,
        'SHOPPING_SECOND',
        (6.8 + visitCount * 1.8) * tempo * this.shoppingPickBoost
      );
    }
    if (phase === 'SHOPPING_SECOND') {
      return this.storeVisualPhase(customerId, 'WALKING_AISLES_SECOND', 4.2 * tempo);
    }
    if (phase === 'WALKING_AISLES_SECOND') {
      if (visitCount === 2 && !hasAssignedLane)
        return this.storeVisualPhase(customerId, phase, 2.2 * tempo);
      if (visitCount === 2)
        return this.storeVisualPhase(customerId, 'TO_CASHIER_WALKWAY', 4.8 * tempo);
      return this.storeVisualPhase(
        customerId,
        'SHOPPING_THIRD',
        (6.2 + visitCount * 1.6) * tempo * this.shoppingPickBoost
      );
    }
    if (phase === 'SHOPPING_THIRD') {
      return this.storeVisualPhase(customerId, 'WALKING_AISLES_THIRD', 3.8 * tempo);
    }
    if (phase === 'WALKING_AISLES_THIRD') {
      if (visitCount === 3 && !hasAssignedLane)
        return this.storeVisualPhase(customerId, phase, 2.2 * tempo);
      if (visitCount === 3)
        return this.storeVisualPhase(customerId, 'TO_CASHIER_WALKWAY', 4.8 * tempo);
      return this.storeVisualPhase(
        customerId,
        'SHOPPING_FOURTH',
        4.8 * tempo * this.shoppingPickBoost
      );
    }
    if (phase === 'SHOPPING_FOURTH' && !hasAssignedLane) {
      return this.storeVisualPhase(customerId, phase, 2.4 * tempo * this.shoppingPickBoost);
    }
    return this.storeVisualPhase(customerId, 'TO_CASHIER_WALKWAY', 4.8 * tempo);
  }

  private laneCenterPercent(index: number, total: number): number {
    if (total <= 1) {
      return 50;
    }
    const spacing = total <= 3 ? 11 : total <= 5 ? 9.5 : 8.2;
    const start = 50 - ((total - 1) * spacing) / 2;
    const x = start + index * spacing;
    return Math.max(18, Math.min(82, x));
  }

  private resolveXY(
    cs: CustomerAnimationState,
    laneX: number,
    laneType?: LaneSnapshot['type'],
    visualStatus?: string
  ): { x: number; y: number } {
    const payingY = laneType === 'SELF_SERVICE' ? 74 : 58;
    const queueY = Math.min(94, payingY + 9 + cs.queueIndex * 4.2);
    const corridorJitter = ((this.hash(`${cs.customerId}-corridor`) % 3) - 1) * 0.45;
    const firstAisle = this.shoppingTarget(cs.customerId, 0);
    const secondAisle = this.shoppingTarget(cs.customerId, 1);
    const thirdAisle = this.shoppingTarget(cs.customerId, 2);
    const fourthAisle = this.shoppingTarget(cs.customerId, 3);
    const entry = this.entranceTarget(cs.customerId);
    const aisleEntry = this.aisleEntryTarget(cs.customerId);
    switch (visualStatus ?? cs.status) {
      case 'ENTERING':
        return entry;
      case 'ENTERING_TO_AISLE':
        return aisleEntry;
      case 'SHOPPING':
        return firstAisle;
      case 'WALKING_AISLES':
        return {
          x: (firstAisle.x + secondAisle.x) / 2,
          y: 31.5 + corridorJitter,
        };
      case 'SHOPPING_SECOND':
        return secondAisle;
      case 'WALKING_AISLES_SECOND':
        return {
          x: (secondAisle.x + thirdAisle.x) / 2,
          y: 32.5 + corridorJitter,
        };
      case 'SHOPPING_THIRD':
        return thirdAisle;
      case 'WALKING_AISLES_THIRD':
        return {
          x: (thirdAisle.x + fourthAisle.x) / 2,
          y: 33.5 + corridorJitter,
        };
      case 'SHOPPING_FOURTH':
        return fourthAisle;
      case 'TO_CASHIER_WALKWAY':
        return { x: laneX, y: 39 };
      case 'TO_CASHIER':
        return { x: laneX, y: 46 };
      case 'IN_QUEUE':
        return { x: laneX, y: queueY };
      case 'WAITING_ASSISTANCE':
        return { x: laneX + 2.6, y: payingY - 2 };
      case 'PAYING':
        return { x: laneX, y: payingY };
      case 'BEING_SERVED':
        return { x: laneX, y: payingY };
      case 'EXIT_WALKWAY':
        return { x: 86, y: 31.5 + corridorJitter };
      case 'TO_EXIT':
        return { x: 89 + this.axisJitter(cs.customerId, 'to-exit', 0.8), y: 13 };
      case 'LEAVING':
        return { x: 94 + this.axisJitter(cs.customerId, 'leaving', 0.8), y: 7 };
      default:
        return { x: -100, y: -100 };
    }
  }

  private entranceTarget(customerId: string): { x: number; y: number } {
    const lane = this.hash(`${customerId}-entry-lane`) % 4;
    const slot = this.hash(`${customerId}-entry-slot`) % 5;
    const x = 5.8 + lane * 1.7 + this.axisJitter(customerId, 'entry-x', 0.4);
    const y = 6.2 + slot * 1.05 + this.axisJitter(customerId, 'entry-y', 0.35);
    return { x, y };
  }

  private aisleEntryTarget(customerId: string): { x: number; y: number } {
    const slot = this.hash(`${customerId}-aisle-entry-slot`) % 6;
    const x = 16.6 + slot * 0.8 + this.axisJitter(customerId, 'aisle-entry-x', 0.45);
    const y = 29.2 + (slot % 3) * 0.95 + this.axisJitter(customerId, 'aisle-entry-y', 0.35);
    return { x, y };
  }

  private axisJitter(customerId: string, axis: string, amplitude: number): number {
    const value = this.hash(`${customerId}-${axis}`) % 5;
    return (value - 2) * amplitude * 0.5;
  }

  private shoppingTarget(customerId: string, offset: number): { x: number; y: number } {
    const aisleShelfColumns = [
      [12, 16],
      [35, 39],
      [58, 62],
      [81, 85],
    ];
    const shelfRows = [14.5, 18, 21.5, 24];
    const order = this.aisleOrder(customerId);
    const aisleIndex = order[offset % order.length];
    const columns = aisleShelfColumns[aisleIndex];
    const columnIndex = this.hash(`${customerId}-shelf-col-${offset}`) % columns.length;
    const rowIndex = this.hash(`${customerId}-shelf-row-${offset}`) % shelfRows.length;
    const xJitter = ((this.hash(`${customerId}-x-jitter-${offset}`) % 3) - 1) * 0.6;
    const yJitter = ((this.hash(`${customerId}-y-jitter-${offset}`) % 3) - 1) * 0.4;
    const x = columns[columnIndex] + xJitter;
    const y = shelfRows[rowIndex] + yJitter;
    return { x, y };
  }

  private aisleOrder(customerId: string): number[] {
    const order = [0, 1, 2, 3];
    let seed = this.hash(`${customerId}-order-seed`);
    for (let i = order.length - 1; i > 0; i--) {
      seed = this.nextSeed(seed);
      const pickIndex = seed % (i + 1);
      const temp = order[i];
      order[i] = order[pickIndex];
      order[pickIndex] = temp;
    }
    return order;
  }

  private aisleVisitCount(itemCount: number, customerId: string): number {
    if (itemCount <= 5) {
      return 1 + (this.hash(`${customerId}-visits`) % 2);
    }
    if (itemCount <= 12) {
      return 2;
    }
    if (itemCount <= 22) {
      return 3;
    }
    return 4;
  }

  private shoppingTempoMultiplier(itemCount: number): number {
    if (itemCount <= 5) {
      return 1.25;
    }
    if (itemCount <= 12) {
      return 1.45;
    }
    if (itemCount <= 22) {
      return 1.7;
    }
    return 2.0;
  }

  private nextSeed(seed: number): number {
    return (seed * 1664525 + 1013904223) >>> 0;
  }

  private createIdleLanes(
    type: LaneSnapshot['type'],
    count: number,
    prefix: string
  ): LaneSnapshot[] {
    return Array.from({ length: count }, (_, index) => ({
      id: `${type.toLowerCase()}-${index + 1}`,
      name: `${prefix} ${index + 1}`,
      type,
      status: 'AVAILABLE',
      queueLength: 0,
      queueCustomerIds: [],
      currentCustomerId: null,
      currentCustomerItems: 0,
      disruptionLabel: null,
      customersServed: 0,
      utilization: 0,
    }));
  }

  get regularLanes(): LaneSnapshot[] {
    if (this.snapshot) {
      return this.snapshot.lanes.filter((lane) => lane.type === 'REGULAR');
    }
    return this.createIdleLanes('REGULAR', this.previewCount(this.regularLanePreviewCount), 'Kasa');
  }

  get selfServiceLanes(): LaneSnapshot[] {
    if (this.snapshot) {
      return this.snapshot.lanes.filter((lane) => lane.type === 'SELF_SERVICE');
    }
    return this.createIdleLanes(
      'SELF_SERVICE',
      this.previewCount(this.selfServiceLanePreviewCount),
      'Self'
    );
  }

  private previewCount(value: number): number {
    const safe = Number.isFinite(value) ? Math.floor(value) : 0;
    return Math.max(0, Math.min(8, safe));
  }

  laneLeftPercent(index: number, total: number): number {
    if (total <= 1) {
      return 50;
    }
    const span = this.laneMaxPercent - this.laneMinPercent;
    return this.laneMinPercent + (span * index) / (total - 1);
  }

  laneWidthPercent(total: number): number {
    const computed = 72 / Math.max(total, 1);
    return Math.max(10, Math.min(24, computed));
  }

  statusClass(status: string): string {
    return (
      (
        {
          AVAILABLE: 'lane-free',
          BUSY: 'lane-busy',
          DISRUPTED: 'lane-disrupted',
          CLOSED: 'lane-closed',
        } as Record<string, string>
      )[status] ?? 'lane-free'
    );
  }

  personIcon(customerId: string): string {
    const icons = ['🧍', '🧑', '👩', '👨'];
    return icons[this.hash(customerId) % icons.length];
  }

  itemIcon(itemCount: number): string {
    if (itemCount >= 25) {
      return '🛒';
    }
    if (itemCount >= 10) {
      return '🧺';
    }
    return '🛍️';
  }

  trackByCustomerId(_: number, customer: PositionedCustomer): string {
    return customer.id;
  }

  trackByWorkerId(_: number, worker: PositionedWorker): string {
    return worker.id;
  }

  private hash(value: string): number {
    let total = 5381;
    for (let i = 0; i < value.length; i++) {
      total = (total * 33) ^ value.charCodeAt(i);
    }
    return Math.abs(total);
  }
}
