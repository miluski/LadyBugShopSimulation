package pl.ladybug.simulation.engine;

import lombok.Data;

@Data
public class LaneStats {
    private String id;
    private String name;
    private String type;
    private int customersServed;
    private double avgServiceTime;
    private double utilization;
    private int disruptionCount;
}
