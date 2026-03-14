package pl.ladybug.simulation.customer;

import lombok.Data;

@Data
public class CustomerAnimationState {
    private final String customerId;
    private AnimationStatus status;
    private String laneId;
    private int queueIndex;
    private int itemCount;
}
