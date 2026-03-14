package pl.ladybug.simulation.engine;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.Random;
import java.util.function.Consumer;

import lombok.extern.slf4j.Slf4j;
import pl.ladybug.simulation.checkout.CheckoutLane;
import pl.ladybug.simulation.checkout.CheckoutType;
import pl.ladybug.simulation.checkout.LaneStatus;
import pl.ladybug.simulation.customer.AnimationStatus;
import pl.ladybug.simulation.customer.Customer;
import pl.ladybug.simulation.customer.CustomerAnimationState;
import pl.ladybug.simulation.disruption.DisruptionType;
import pl.ladybug.simulation.settings.SimulationSettings;
import pl.ladybug.simulation.snapshot.EventLogEntry;
import pl.ladybug.simulation.snapshot.LaneSnapshot;
import pl.ladybug.simulation.snapshot.StateSnapshot;

@Slf4j
@SuppressWarnings("java:S115")
public class SimulationEngine {

    private static final double regularMeanPerItem = 4.4;
    private static final double regularStdPerItem = 1.4;
    private static final double selfMeanPerItem = 6.2;
    private static final double selfStdPerItem = 1.9;
    private static final double storeOpenHour = 8.0;
    private static final int selfServiceItemLimit = 20;

    private final SimulationSettings settings;
    private final Random rng;
    private final Map<String, CheckoutLane> lanes = new LinkedHashMap<>();
    private final PriorityQueue<SimulationEvent> eventQueue = new PriorityQueue<>();
    private final Map<String, CustomerAnimationState> customerPositions = new LinkedHashMap<>();
    private final List<Customer> completedCustomers = new ArrayList<>();
    private final List<EventLogEntry> allLogs = new ArrayList<>();
    private final List<StateSnapshot> snapshots = new ArrayList<>();
    private final List<String> leavingCustomers = new ArrayList<>();
    private final Consumer<StateSnapshot> snapshotListener;

    private double clock = 0.0;
    private int customerCounter = 0;
    private boolean closingAnnounced = false;

    public SimulationEngine(SimulationSettings settings) {
        this(settings, snapshot -> {
        });
    }

    public SimulationEngine(SimulationSettings settings, Consumer<StateSnapshot> snapshotListener) {
        this.settings = settings;
        long seed = settings.getRandomSeed() == 0 ? System.currentTimeMillis() : settings.getRandomSeed();
        this.rng = new Random(seed);
        this.snapshotListener = snapshotListener;
    }

    public SimulationResult run() {
        initialize();
        processAllEvents();
        return SimulationResult.compute(completedCustomers, lanes.values(), allLogs, settings);
    }

    public List<StateSnapshot> getSnapshots() {
        return snapshots;
    }

    public List<EventLogEntry> getAllLogs() {
        return allLogs;
    }

    private void initialize() {
        createLanes();
        scheduleNextArrival(0.0);
        scheduleInitialInfraDisruptions();
    }

    private void createLanes() {
        for (int i = 1; i <= settings.getRegularLanes(); i++) {
            addLane("K" + i, "Kasa " + i, CheckoutType.REGULAR);
        }
        for (int i = 1; i <= settings.getSelfServiceLanes(); i++) {
            addLane("S" + i, "Kasa Samoobsługowa " + i, CheckoutType.SELF_SERVICE);
        }
    }

    private void addLane(String id, String name, CheckoutType type) {
        lanes.put(id, new CheckoutLane(id, name, type));
    }

    private void scheduleInitialInfraDisruptions() {
        lanes.values().stream()
                .filter(l -> l.getType() == CheckoutType.REGULAR)
                .forEach(this::scheduleRegularLaneDisruptions);
    }

    private void scheduleRegularLaneDisruptions(CheckoutLane lane) {
        double registerMtbf = 60.0 / (settings.getProbRegisterFailure() / 100.0);
        double terminalMtbf = 60.0 / (settings.getProbTerminalFailure() / 100.0);
        tryScheduleDisruption(lane.getId(), DisruptionType.REGISTER_FAILURE, registerMtbf);
        tryScheduleDisruption(lane.getId(), DisruptionType.TERMINAL_FAILURE, terminalMtbf);
    }

    private void tryScheduleDisruption(String laneId, DisruptionType type, double mtbf) {
        double t = Distributions.nextExponential(rng, mtbf);
        if (t < settings.getSimulationDuration()) {
            enqueue(disruptionStartEvent(t, laneId, type));
        }
    }

    private void processAllEvents() {
        while (!eventQueue.isEmpty()) {
            SimulationEvent ev = eventQueue.poll();
            announceClosingIfNeeded(ev.getTime());
            if (!skipAfterClosing(ev)) {
                clock = ev.getTime();
                dispatch(ev);
                StateSnapshot snapshot = buildSnapshot();
                snapshots.add(snapshot);
                snapshotListener.accept(snapshot);
                clearLeavingCustomers();
            }
            if (closingAnnounced && !hasCustomersInStore()) {
                eventQueue.clear();
            }
        }
        announceClosingIfNeeded(clock);
        closeStoreLanes();
        StateSnapshot lastSnapshot = buildSnapshot();
        snapshots.add(lastSnapshot);
        snapshotListener.accept(lastSnapshot);
        addLog(EventLogEntry.info(clock, formatTime(clock), EventType.SIMULATION_END, null,
                "Symulacja zakończona — obsłużono " + completedCustomers.size() + " klientów"));
    }

    private void announceClosingIfNeeded(double eventTime) {
        if (closingAnnounced || eventTime < settings.getSimulationDuration())
            return;
        closingAnnounced = true;
        clock = settings.getSimulationDuration();
        addLog(EventLogEntry.info(clock, formatTime(clock), EventType.SIMULATION_END, null,
                "Sklep kończy pracę — brak nowych wejść, trwa kończenie zakupów"));
    }

    private boolean skipAfterClosing(SimulationEvent ev) {
        return closingAnnounced && ev.getType() == EventType.CUSTOMER_ARRIVAL;
    }

    private boolean hasCustomersInStore() {
        return lanes.values().stream().mapToInt(CheckoutLane::getTotalOccupancy).sum() > 0;
    }

    private void closeStoreLanes() {
        lanes.values().forEach(lane -> {
            if (lane.getCurrentCustomer() != null || !lane.getQueue().isEmpty())
                return;
            lane.setStatus(LaneStatus.CLOSED);
            lane.setActiveDisruption(null);
            lane.setDisruptionEndTime(0.0);
        });
        addLog(EventLogEntry.info(clock, formatTime(clock), EventType.SIMULATION_END, null,
                "Pracownicy zamykają stanowiska i opuszczają sklep"));
    }

    private void dispatch(SimulationEvent ev) {
        switch (ev.getType()) {
            case CUSTOMER_ARRIVAL -> handleArrival();
            case SERVICE_START -> handleServiceStart(ev);
            case SERVICE_END -> handleServiceEnd(ev);
            case DISRUPTION_START -> handleDisruptionStart(ev);
            case DISRUPTION_END -> handleDisruptionEnd(ev);
            default -> handleArrival();
        }
    }

    private void handleArrival() {
        if (clock >= settings.getSimulationDuration()) {
            return;
        }
        Customer customer = createCustomer();
        CheckoutLane lane = chooseLane(customer.getItemCount());
        if (lane == null) {
            logCustomerTurnedAway(customer);
            scheduleNextArrival(clock);
            return;
        }
        assignCustomerToLane(customer, lane);
        scheduleNextArrival(clock);
    }

    private Customer createCustomer() {
        customerCounter++;
        int items = Distributions.nextItemCount(rng);
        Customer c = new Customer(
                "C" + customerCounter, items,
                rng.nextDouble() < 0.12,
                rng.nextDouble() < 0.78,
                rng.nextDouble() < 0.15);
        c.setArrivalTime(clock);
        trackCustomer(c.getId(), AnimationStatus.ENTERING, null, 0, items);
        return c;
    }

    private void assignCustomerToLane(Customer c, CheckoutLane lane) {
        c.setAssignedLaneId(lane.getId());
        c.setUsedCheckoutType(lane.getType());
        c.setQueueJoinTime(clock);
        if (lane.getCurrentCustomer() == null && lane.isOperational()) {
            enqueue(serviceStartEvent(clock, lane.getId(), c));
        } else {
            lane.getQueue().add(c);
            updateCustomerPosition(c.getId(), AnimationStatus.IN_QUEUE, lane.getId(), lane.getQueueLength() - 1);
            logCustomerQueued(c, lane);
        }
    }

    private void handleServiceStart(SimulationEvent ev) {
        CheckoutLane lane = getLane(ev.getLaneId());
        Customer c = ev.getCustomer();
        if (lane == null || c == null)
            return;
        applyServiceStart(lane, c);
        double serviceTime = calcServiceTime(lane, c);
        enqueue(serviceEndEvent(clock + serviceTime, lane.getId(), c));
        if (lane.getType() == CheckoutType.SELF_SERVICE)
            scheduleSelfServiceDisruptions(lane, c, serviceTime);
        if (lane.getType() == CheckoutType.REGULAR)
            scheduleRegularCheckoutDisruptions(lane, c, serviceTime);
        schedulePriceCheckIfNeeded(lane, serviceTime);
        logServiceStart(c, lane, serviceTime);
    }

    private void scheduleRegularCheckoutDisruptions(CheckoutLane lane, Customer c, double serviceTime) {
        if (!c.isPaysWithCard() && rng.nextDouble() < settings.getProbNoChange() / 100.0) {
            enqueue(disruptionStartEvent(clock + serviceTime * 0.95, lane.getId(), DisruptionType.NO_CHANGE));
        }
    }

    private void applyServiceStart(CheckoutLane lane, Customer c) {
        lane.setStatus(LaneStatus.BUSY);
        lane.setCurrentCustomer(c);
        lane.setBusySince(clock);
        c.setServiceStartTime(clock);
        updateCustomerPosition(c.getId(), AnimationStatus.BEING_SERVED, lane.getId(), 0);
    }

    private void handleServiceEnd(SimulationEvent ev) {
        CheckoutLane lane = getLane(ev.getLaneId());
        Customer c = ev.getCustomer();
        if (lane == null || c == null)
            return;
        if (isDisruptionActive(lane)) {
            requeueServiceEnd(lane, c);
            return;
        }
        finalizeService(lane, c);
        resumeQueueIfPossible(lane);
    }

    private boolean isDisruptionActive(CheckoutLane lane) {
        return lane.getStatus() == LaneStatus.DISRUPTED && clock < lane.getDisruptionEndTime();
    }

    private void requeueServiceEnd(CheckoutLane lane, Customer c) {
        enqueue(serviceEndEvent(lane.getDisruptionEndTime() + 0.1, lane.getId(), c));
    }

    private void finalizeService(CheckoutLane lane, Customer c) {
        c.setServiceEndTime(clock);
        completedCustomers.add(c);
        lane.setCustomersServed(lane.getCustomersServed() + 1);
        lane.setTotalServiceTime(lane.getTotalServiceTime() + c.getServiceTime());
        if (lane.getBusySince() > 0)
            lane.setTotalBusyTime(lane.getTotalBusyTime() + (clock - lane.getBusySince()));
        lane.setCurrentCustomer(null);
        lane.setStatus(LaneStatus.AVAILABLE);
        updateCustomerPosition(c.getId(), AnimationStatus.LEAVING, lane.getId(), 0);
        leavingCustomers.add(c.getId());
        logServiceEnd(c);
    }

    private void clearLeavingCustomers() {
        for (String id : leavingCustomers) {
            customerPositions.remove(id);
        }
        leavingCustomers.clear();
    }

    private void resumeQueueIfPossible(CheckoutLane lane) {
        if (!lane.getQueue().isEmpty() && lane.isOperational()) {
            Customer next = lane.getQueue().poll();
            refreshQueuePositions(lane);
            enqueue(serviceStartEvent(clock, lane.getId(), next));
        }
    }

    private void handleDisruptionStart(SimulationEvent ev) {
        CheckoutLane lane = getLane(ev.getLaneId());
        if (lane == null)
            return;
        DisruptionType type = ev.getDisruptionType();
        double duration = Distributions.nextDisruptionDuration(rng, type.getMinDurationMin(), type.getMaxDurationMin());
        applyDisruption(lane, type, duration);
        enqueue(disruptionEndEvent(clock + duration, lane.getId(), type));
        logDisruptionStart(lane, type, duration);
    }

    private void applyDisruption(CheckoutLane lane, DisruptionType type, double duration) {
        lane.setStatus(LaneStatus.DISRUPTED);
        lane.setActiveDisruption(type);
        lane.setDisruptionEndTime(clock + duration);
        lane.setDisruptionCount(lane.getDisruptionCount() + 1);
    }

    private void handleDisruptionEnd(SimulationEvent ev) {
        CheckoutLane lane = getLane(ev.getLaneId());
        if (lane == null)
            return;
        clearDisruption(lane, ev.getDisruptionType());
        resumeAfterDisruption(lane);
        scheduleNextInfraDisruption(lane, ev.getDisruptionType());
    }

    private void clearDisruption(CheckoutLane lane, DisruptionType type) {
        lane.setActiveDisruption(null);
        addLog(EventLogEntry.info(clock, formatTime(clock), EventType.DISRUPTION_END, lane.getId(),
                "✔ " + lane.getName() + ": usunięto — " + type.getPolishLabel()));
    }

    private void resumeAfterDisruption(CheckoutLane lane) {
        if (lane.getCurrentCustomer() != null) {
            lane.setStatus(LaneStatus.BUSY);
            lane.setBusySince(clock);
        } else if (!lane.getQueue().isEmpty()) {
            Customer next = lane.getQueue().poll();
            lane.setStatus(LaneStatus.AVAILABLE);
            refreshQueuePositions(lane);
            enqueue(serviceStartEvent(clock, lane.getId(), next));
        } else {
            lane.setStatus(LaneStatus.AVAILABLE);
        }
    }

    private void scheduleNextInfraDisruption(CheckoutLane lane, DisruptionType type) {
        if (clock >= settings.getSimulationDuration())
            return;
        if (type != DisruptionType.REGISTER_FAILURE && type != DisruptionType.TERMINAL_FAILURE)
            return;
        double mtbf = type == DisruptionType.REGISTER_FAILURE
                ? 60.0 / (settings.getProbRegisterFailure() / 100.0)
                : 60.0 / (settings.getProbTerminalFailure() / 100.0);
        tryScheduleDisruption(lane.getId(), type, mtbf);
    }

    private void scheduleSelfServiceDisruptions(CheckoutLane lane, Customer c, double serviceTime) {
        if (rng.nextDouble() < settings.getProbScanFailure() / 100.0)
            enqueue(disruptionStartEvent(clock + rng.nextDouble() * serviceTime * 0.8, lane.getId(),
                    DisruptionType.SCAN_FAILURE));
        if (c.isHasAlcohol() && rng.nextDouble() < settings.getProbAlcoholApproval() / 100.0)
            enqueue(disruptionStartEvent(clock + rng.nextDouble() * serviceTime * 0.9, lane.getId(),
                    DisruptionType.ALCOHOL_APPROVAL));
        if (c.isHasBreadItem() && rng.nextDouble() < settings.getProbBreadCode() / 100.0)
            enqueue(disruptionStartEvent(clock + rng.nextDouble() * serviceTime * 0.6, lane.getId(),
                    DisruptionType.BREAD_CODE_INQUIRY));
        if (rng.nextDouble() < settings.getProbEmployeeAssistance() / 100.0)
            enqueue(disruptionStartEvent(clock + rng.nextDouble() * serviceTime * 0.5, lane.getId(),
                    DisruptionType.EMPLOYEE_ASSISTANCE));
    }

    private void schedulePriceCheckIfNeeded(CheckoutLane lane, double serviceTime) {
        if (rng.nextDouble() < settings.getProbPriceCheck() / 100.0)
            enqueue(disruptionStartEvent(clock + rng.nextDouble() * serviceTime * 0.7, lane.getId(),
                    DisruptionType.PRICE_CHECK));
    }

    private CheckoutLane chooseLane(int items) {
        List<CheckoutLane> candidates = getEligibleLanes(items);
        if (candidates.isEmpty())
            return null;
        candidates = preferSelfServiceForSmallOrders(candidates, items);
        return candidates.stream().min(Comparator.comparingInt(CheckoutLane::getTotalOccupancy)).orElse(null);
    }

    private List<CheckoutLane> getEligibleLanes(int items) {
        return lanes.values().stream()
                .filter(CheckoutLane::isOperational)
                .filter(l -> !(l.getType() == CheckoutType.SELF_SERVICE && items > selfServiceItemLimit))
                .toList();
    }

    private List<CheckoutLane> preferSelfServiceForSmallOrders(List<CheckoutLane> candidates, int items) {
        if (items > 5 || rng.nextDouble() >= 0.70)
            return candidates;
        List<CheckoutLane> selfOnly = candidates.stream()
                .filter(l -> l.getType() == CheckoutType.SELF_SERVICE).toList();
        return selfOnly.isEmpty() ? candidates : selfOnly;
    }

    private double calcServiceTime(CheckoutLane lane, Customer c) {
        boolean isRegular = lane.getType() == CheckoutType.REGULAR;
        return Distributions.nextServiceTime(rng, c.getItemCount(),
                isRegular ? regularMeanPerItem : selfMeanPerItem,
                isRegular ? regularStdPerItem : selfStdPerItem);
    }

    private double arrivalRate(double t) {
        if (t < 60)
            return 1.0;
        if (t < 120)
            return 1.8;
        if (t < 240)
            return 2.4;
        if (t < 360)
            return 3.8;
        if (t < 420)
            return 2.8;
        return 3.1;
    }

    private void scheduleNextArrival(double from) {
        double t = from + Distributions.nextInterArrival(rng, arrivalRate(from));
        if (t <= settings.getSimulationDuration()) {
            enqueue(SimulationEvent.builder().time(t).type(EventType.CUSTOMER_ARRIVAL).build());
        }
    }

    private void refreshQueuePositions(CheckoutLane lane) {
        int idx = 0;
        for (Customer c : lane.getQueue()) {
            updateCustomerPosition(c.getId(), AnimationStatus.IN_QUEUE, lane.getId(), idx++);
        }
    }

    private void trackCustomer(String id, AnimationStatus status, String laneId, int qi, int items) {
        CustomerAnimationState state = new CustomerAnimationState(id);
        state.setStatus(status);
        state.setLaneId(laneId);
        state.setQueueIndex(qi);
        state.setItemCount(items);
        customerPositions.put(id, state);
    }

    private void updateCustomerPosition(String id, AnimationStatus status, String laneId, int qi) {
        CustomerAnimationState state = customerPositions.get(id);
        if (state == null)
            return;
        state.setStatus(status);
        state.setLaneId(laneId);
        state.setQueueIndex(qi);
    }

    private StateSnapshot buildSnapshot() {
        StateSnapshot snap = new StateSnapshot();
        snap.setSimTime(clock);
        snap.setSimTimeFormatted(formatTime(clock));
        snap.setLanes(buildLaneSnapshots());
        snap.setTotalArrived(customerCounter);
        snap.setTotalServed(completedCustomers.size());
        snap.setTotalInQueue(lanes.values().stream().mapToInt(CheckoutLane::getQueueLength).sum());
        snap.setNewLogs(recentLogs(5));
        snap.setCustomerPositions(copyCustomerPositions());
        return snap;
    }

    private Map<String, CustomerAnimationState> copyCustomerPositions() {
        Map<String, CustomerAnimationState> copied = new LinkedHashMap<>();
        customerPositions.forEach((id, state) -> copied.put(id, copyCustomerState(state)));
        return copied;
    }

    private CustomerAnimationState copyCustomerState(CustomerAnimationState source) {
        CustomerAnimationState target = new CustomerAnimationState(source.getCustomerId());
        target.setStatus(source.getStatus());
        target.setLaneId(source.getLaneId());
        target.setQueueIndex(source.getQueueIndex());
        target.setItemCount(source.getItemCount());
        return target;
    }

    private List<LaneSnapshot> buildLaneSnapshots() {
        return lanes.values().stream().map(this::toLaneSnapshot).toList();
    }

    private LaneSnapshot toLaneSnapshot(CheckoutLane lane) {
        LaneSnapshot ls = new LaneSnapshot();
        ls.setId(lane.getId());
        ls.setName(lane.getName());
        ls.setType(lane.getType().name());
        ls.setStatus(lane.getStatus());
        ls.setQueueLength(lane.getQueueLength());
        ls.setCustomersServed(lane.getCustomersServed());
        ls.setUtilization(clock > 0 ? Math.min(1.0, lane.getTotalBusyTime() / clock) : 0.0);
        if (lane.getCurrentCustomer() != null) {
            ls.setCurrentCustomerId(lane.getCurrentCustomer().getId());
            ls.setCurrentCustomerItems(lane.getCurrentCustomer().getItemCount());
        }
        if (lane.getActiveDisruption() != null)
            ls.setDisruptionLabel(lane.getActiveDisruption().getPolishLabel());
        ls.setQueueCustomerIds(lane.getQueue().stream().map(Customer::getId).toList());
        return ls;
    }

    private List<EventLogEntry> recentLogs(int count) {
        int size = allLogs.size();
        int start = Math.max(0, size - count);
        return new ArrayList<>(allLogs.subList(start, size));
    }

    private String formatTime(double minutes) {
        int total = (int) Math.round(minutes) + (int) (storeOpenHour * 60);
        return String.format("%02d:%02d", (total / 60) % 24, total % 60);
    }

    private CheckoutLane getLane(String id) {
        return lanes.get(id);
    }

    private void enqueue(SimulationEvent ev) {
        eventQueue.add(ev);
    }

    private void addLog(EventLogEntry entry) {
        allLogs.add(entry);
    }

    private SimulationEvent serviceStartEvent(double t, String laneId, Customer c) {
        return SimulationEvent.builder().time(t).type(EventType.SERVICE_START).laneId(laneId).customer(c).build();
    }

    private SimulationEvent serviceEndEvent(double t, String laneId, Customer c) {
        return SimulationEvent.builder().time(t).type(EventType.SERVICE_END).laneId(laneId).customer(c).build();
    }

    private SimulationEvent disruptionStartEvent(double t, String laneId, DisruptionType type) {
        return SimulationEvent.builder().time(t).type(EventType.DISRUPTION_START).laneId(laneId).disruptionType(type)
                .build();
    }

    private SimulationEvent disruptionEndEvent(double t, String laneId, DisruptionType type) {
        return SimulationEvent.builder().time(t).type(EventType.DISRUPTION_END).laneId(laneId).disruptionType(type)
                .build();
    }

    private void logCustomerTurnedAway(Customer c) {
        addLog(EventLogEntry.warn(clock, formatTime(clock), EventType.CUSTOMER_ARRIVAL, null, "–",
                "Klient " + c.getId() + " (" + c.getItemCount() + " art.) opuścił sklep — brak wolnych kas"));
    }

    private void logCustomerQueued(Customer c, CheckoutLane lane) {
        String alcohol = c.isHasAlcohol() ? " 🍺" : "";
        addLog(EventLogEntry.info(clock, formatTime(clock), EventType.CUSTOMER_ARRIVAL, lane.getId(),
                "Klient " + c.getId() + " (" + c.getItemCount() + " art." + alcohol + ") → " +
                        lane.getName() + " (poz. " + lane.getQueueLength() + ")"));
    }

    private void logServiceStart(Customer c, CheckoutLane lane, double serviceTime) {
        addLog(EventLogEntry.info(clock, formatTime(clock), EventType.SERVICE_START, lane.getId(),
                "▶ " + c.getId() + " obsługiwany przy " + lane.getName() +
                        " — " + String.format("%.1f", serviceTime) + " min"));
    }

    private void logServiceEnd(Customer c) {
        addLog(EventLogEntry.info(clock, formatTime(clock), EventType.SERVICE_END, null,
                "✓ " + c.getId() + " zakończył — czekał " +
                        String.format("%.1f", c.getWaitTime()) + " min, obsługa " +
                        String.format("%.1f", c.getServiceTime()) + " min"));
    }

    private void logDisruptionStart(CheckoutLane lane, DisruptionType type, double duration) {
        boolean isCritical = type == DisruptionType.REGISTER_FAILURE || type == DisruptionType.TERMINAL_FAILURE;
        if (isCritical) {
            addLog(EventLogEntry.error(clock, formatTime(clock), EventType.DISRUPTION_START, type, lane.getId(),
                    "⚠ " + lane.getName() + ": " + type.getPolishLabel() + " — " + String.format("%.1f", duration)
                            + " min"));
        } else {
            addLog(EventLogEntry.warn(clock, formatTime(clock), EventType.DISRUPTION_START, type, lane.getId(),
                    "⚠ " + lane.getName() + ": " + type.getPolishLabel() + " — " + String.format("%.1f", duration)
                            + " min"));
        }
    }
}
