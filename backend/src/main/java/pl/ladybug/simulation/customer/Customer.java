package pl.ladybug.simulation.customer;

import lombok.Data;
import pl.ladybug.simulation.checkout.CheckoutType;

@Data
public class Customer {

    private final String id;
    private final int itemCount;
    private final boolean hasAlcohol;
    private final boolean paysWithCard;
    private final boolean hasBreadItem;

    private double arrivalTime;
    private double queueJoinTime;
    private double serviceStartTime;
    private double serviceEndTime;
    private String assignedLaneId;
    private CheckoutType usedCheckoutType;

    public double getWaitTime() {
        if (serviceStartTime == 0) return 0;
        return serviceStartTime - queueJoinTime;
    }

    public double getServiceTime() {
        if (serviceEndTime == 0 || serviceStartTime == 0) return 0;
        return serviceEndTime - serviceStartTime;
    }

    public double getTotalTime() {
        if (serviceEndTime == 0) return 0;
        return serviceEndTime - arrivalTime;
    }
}
