export type LaneStatus = 'AVAILABLE' | 'BUSY' | 'DISRUPTED' | 'CLOSED';
export type CheckoutType = 'REGULAR' | 'SELF_SERVICE';
export type SimulationPhase = 'IDLE' | 'COMPUTING' | 'REPLAYING' | 'COMPLETED';
export type AnimationStatus = 'ENTERING' | 'IN_QUEUE' | 'BEING_SERVED' | 'LEAVING';

export interface CustomerAnimationState {
  customerId: string;
  status: AnimationStatus;
  laneId: string | null;
  queueIndex: number;
  itemCount: number;
}

export interface LaneSnapshot {
  id: string;
  name: string;
  type: CheckoutType;
  status: LaneStatus;
  queueLength: number;
  queueCustomerIds: string[];
  currentCustomerId: string | null;
  currentCustomerItems: number;
  disruptionLabel: string | null;
  customersServed: number;
  utilization: number;
}

export interface LogEntry {
  simTime: number;
  simTimeFormatted: string;
  eventType: string;
  disruptionType: string | null;
  laneId: string;
  message: string;
  severity: 'INFO' | 'WARN' | 'ERROR';
}

export interface StateSnapshot {
  simTime: number;
  simTimeFormatted: string;
  lanes: LaneSnapshot[];
  totalArrived: number;
  totalServed: number;
  totalInQueue: number;
  newLogs: LogEntry[];
  customerPositions: Record<string, CustomerAnimationState>;
}
