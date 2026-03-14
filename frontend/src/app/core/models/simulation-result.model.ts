import { CheckoutType } from './state-snapshot.model';

export interface LaneStats {
  id: string;
  name: string;
  type: CheckoutType;
  customersServed: number;
  avgServiceTime: number;
  utilization: number;
  disruptionCount: number;
}

export interface SimulationResult {
  totalCustomersArrived: number;
  totalCustomersServed: number;
  simulationDurationMinutes: number;
  avgWaitTimeMin: number;
  maxWaitTimeMin: number;
  minWaitTimeMin: number;
  stdDevWaitTimeMin: number;
  waitTimeHistogram: number[];
  avgServiceTimeMin: number;
  maxServiceTimeMin: number;
  stdDevServiceTimeMin: number;
  serviceTimeHistogram: number[];
  laneStats: LaneStats[];
  disruptionCounts: Record<string, number>;
  totalDisruptions: number;
  correlationItemsVsServiceTime: number;
  recommendations: string[];
  allWaitTimes: number[];
  throughputPerSegment: number[];
}
