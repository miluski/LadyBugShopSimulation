package pl.ladybug.simulation.checkout;

public enum LaneStatus {
    AVAILABLE("Wolna"),
    BUSY("Zajęta"),
    DISRUPTED("Awaria/Problem"),
    CLOSED("Zamknięta");

    private final String polishLabel;

    LaneStatus(String polishLabel) {
        this.polishLabel = polishLabel;
    }

    public String getPolishLabel() {
        return polishLabel;
    }
}
