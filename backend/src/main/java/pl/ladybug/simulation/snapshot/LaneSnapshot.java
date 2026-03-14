package pl.ladybug.simulation.snapshot;

import java.util.ArrayList;
import java.util.List;

import lombok.Data;
import pl.ladybug.simulation.checkout.LaneStatus;

@Data
public class LaneSnapshot {
    private String id;
    private String name;
    private String type;
    private LaneStatus status;
    private int queueLength;
    private String currentCustomerId;
    private int currentCustomerItems;
    private String disruptionLabel;
    private int customersServed;
    private double utilization;
    private List<String> queueCustomerIds = new ArrayList<>();
}
