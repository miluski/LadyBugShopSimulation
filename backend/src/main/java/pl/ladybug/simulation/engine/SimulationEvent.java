package pl.ladybug.simulation.engine;

import lombok.Builder;
import lombok.Data;
import pl.ladybug.simulation.customer.Customer;
import pl.ladybug.simulation.disruption.DisruptionType;

@Data
@Builder
public class SimulationEvent implements Comparable<SimulationEvent> {

    private final double time;
    private final EventType type;
    private final String laneId;
    private final Customer customer;
    private final DisruptionType disruptionType;

    @Override
    public int compareTo(SimulationEvent other) {
        int cmp = Double.compare(this.time, other.time);
        return cmp != 0 ? cmp : Integer.compare(rank(this.type), rank(other.type));
    }

    private static int rank(EventType t) {
        return switch (t) {
            case DISRUPTION_END -> 0;
            case SERVICE_END    -> 1;
            case SERVICE_START  -> 2;
            default             -> 3;
        };
    }
}
