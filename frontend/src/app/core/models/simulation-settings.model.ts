export interface SimulationSettings {
  simulationDuration: number;
  regularLanes: number;
  selfServiceLanes: number;
  replaySpeedFactor: number;
  randomSeed: number;
  probCashRegisterFailure: number;
  probScanFailure: number;
  probAlcoholApproval: number;
  probBreadCode: number;
  probNoChange: number;
  probTerminalFailure: number;
  probPriceCheck: number;
  probEmployeeAssistance: number;
}

export function defaultSettings(): SimulationSettings {
  return {
    simulationDuration: 480,
    regularLanes: 3,
    selfServiceLanes: 3,
    replaySpeedFactor: 1,
    randomSeed: 0,
    probCashRegisterFailure: 1.5,
    probScanFailure: 6,
    probAlcoholApproval: 12,
    probBreadCode: 8,
    probNoChange: 3,
    probTerminalFailure: 0.8,
    probPriceCheck: 4,
    probEmployeeAssistance: 5,
  };
}
