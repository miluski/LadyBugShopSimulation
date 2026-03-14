package pl.ladybug.simulation.snapshot;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import lombok.Data;
import pl.ladybug.simulation.customer.CustomerAnimationState;

@Data
public class StateSnapshot {
    private double simTime;
    private String simTimeFormatted;
    private List<LaneSnapshot> lanes;
    private int totalArrived;
    private int totalServed;
    private int totalInQueue;
    private List<EventLogEntry> newLogs = new ArrayList<>();
    private Map<String, CustomerAnimationState> customerPositions;
}
