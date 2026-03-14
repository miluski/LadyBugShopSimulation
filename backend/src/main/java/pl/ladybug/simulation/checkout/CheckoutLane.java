package pl.ladybug.simulation.checkout;

import java.util.ArrayDeque;
import java.util.Deque;

import lombok.Data;
import pl.ladybug.simulation.customer.Customer;
import pl.ladybug.simulation.disruption.DisruptionType;

@Data
public class CheckoutLane {

    private final String id;
    private final String name;
    private final CheckoutType type;

    private LaneStatus status = LaneStatus.AVAILABLE;
    private final Deque<Customer> queue = new ArrayDeque<>();
    private Customer currentCustomer;
    private DisruptionType activeDisruption;
    private double disruptionEndTime;

    private int customersServed = 0;
    private double totalServiceTime = 0.0;
    private double totalBusyTime = 0.0;
    private double busySince = 0.0;
    private int disruptionCount = 0;

    public int getQueueLength() {
        return queue.size();
    }

    public int getTotalOccupancy() {
        return queue.size() + (currentCustomer != null ? 1 : 0);
    }

    public boolean isOperational() {
        return status != LaneStatus.DISRUPTED && status != LaneStatus.CLOSED;
    }
}
