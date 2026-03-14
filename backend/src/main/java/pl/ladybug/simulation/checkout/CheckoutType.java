package pl.ladybug.simulation.checkout;

public enum CheckoutType {
    REGULAR("Kasa tradycyjna"),
    SELF_SERVICE("Kasa samoobsługowa");

    private final String polishLabel;

    CheckoutType(String polishLabel) {
        this.polishLabel = polishLabel;
    }

    public String getPolishLabel() { return polishLabel; }
}
