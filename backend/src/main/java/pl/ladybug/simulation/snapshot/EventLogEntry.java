package pl.ladybug.simulation.snapshot;

import lombok.Data;
import pl.ladybug.simulation.disruption.DisruptionType;
import pl.ladybug.simulation.engine.EventType;

@Data
public class EventLogEntry {

    private final double simTime;
    private final String simTimeFormatted;
    private final EventType eventType;
    private final DisruptionType disruptionType;
    private final String laneId;
    private final String message;
    private final String severity;

    public static EventLogEntry info(double t, String tf, EventType type, String lane, String msg) {
        return new EventLogEntry(t, tf, type, null, lane, msg, "INFO");
    }

    public static EventLogEntry warn(double t, String tf, EventType type, DisruptionType d, String lane, String msg) {
        return new EventLogEntry(t, tf, type, d, lane, msg, "WARN");
    }

    public static EventLogEntry error(double t, String tf, EventType type, DisruptionType d, String lane, String msg) {
        return new EventLogEntry(t, tf, type, d, lane, msg, "ERROR");
    }
}
