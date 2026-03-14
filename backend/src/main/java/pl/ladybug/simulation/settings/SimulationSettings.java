package pl.ladybug.simulation.settings;

import lombok.Data;

@Data
public class SimulationSettings {

    private double simulationDuration = 480.0;
    private int regularLanes = 3;
    private int selfServiceLanes = 3;
    private double replaySpeedFactor = 60.0;
    private long randomSeed = 0;

    private double probRegisterFailure   = 1.5;
    private double probScanFailure       = 6.0;
    private double probAlcoholApproval   = 12.0;
    private double probBreadCode         = 8.0;
    private double probNoChange          = 3.0;
    private double probTerminalFailure   = 0.8;
    private double probPriceCheck        = 4.0;
    private double probEmployeeAssistance = 5.0;
}
