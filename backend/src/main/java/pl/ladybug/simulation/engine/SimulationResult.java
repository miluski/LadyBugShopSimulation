package pl.ladybug.simulation.engine;

import java.util.ArrayList;
import java.util.Collection;
import java.util.DoubleSummaryStatistics;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import lombok.Data;
import pl.ladybug.simulation.checkout.CheckoutLane;
import pl.ladybug.simulation.customer.Customer;
import pl.ladybug.simulation.disruption.DisruptionType;
import pl.ladybug.simulation.settings.SimulationSettings;
import pl.ladybug.simulation.snapshot.EventLogEntry;

@Data
@SuppressWarnings("java:S1450")
public class SimulationResult {

    private int totalCustomersArrived;
    private int totalCustomersServed;
    private double simulationDurationMinutes;

    private double avgWaitTimeMin;
    private double maxWaitTimeMin;
    private double minWaitTimeMin;
    private double stdDevWaitTimeMin;
    private int[] waitTimeHistogram;

    private double avgServiceTimeMin;
    private double maxServiceTimeMin;
    private double stdDevServiceTimeMin;
    private int[] serviceTimeHistogram;

    private List<LaneStats> laneStats;
    private Map<String, Integer> disruptionCounts;
    private int totalDisruptions;
    private double correlationItemsVsServiceTime;
    private List<String> recommendations;
    private List<Double> allWaitTimes;
    private int[] throughputPerSegment;

    public static SimulationResult compute(List<Customer> customers,
            Collection<CheckoutLane> lanes,
            List<EventLogEntry> logs,
            SimulationSettings settings) {
        SimulationResult r = new SimulationResult();
        r.simulationDurationMinutes = settings.getSimulationDuration();
        r.totalCustomersServed = customers.size();
        if (customers.isEmpty())
            return r;
        r.computeWaitStats(customers);
        r.computeServiceStats(customers);
        r.correlationItemsVsServiceTime = pearsonCorrelation(
                customers.stream().mapToDouble(Customer::getItemCount).toArray(),
                customers.stream().mapToDouble(Customer::getServiceTime).toArray());
        r.laneStats = buildLaneStatsList(lanes, settings);
        r.disruptionCounts = buildDisruptionCounts(logs);
        r.totalDisruptions = r.disruptionCounts.values().stream().mapToInt(i -> i).sum();
        r.throughputPerSegment = buildThroughput(customers, settings);
        r.recommendations = buildRecommendations(r, lanes);
        return r;
    }

    private void computeWaitStats(List<Customer> customers) {
        DoubleSummaryStatistics stats = customers.stream().mapToDouble(Customer::getWaitTime).summaryStatistics();
        avgWaitTimeMin = stats.getAverage();
        maxWaitTimeMin = stats.getMax();
        minWaitTimeMin = stats.getMin();
        allWaitTimes = customers.stream().map(Customer::getWaitTime).toList();
        stdDevWaitTimeMin = stdDev(allWaitTimes, avgWaitTimeMin);
        waitTimeHistogram = buildHistogram(allWaitTimes, 2, 30);
    }

    private void computeServiceStats(List<Customer> customers) {
        DoubleSummaryStatistics stats = customers.stream().mapToDouble(Customer::getServiceTime).summaryStatistics();
        avgServiceTimeMin = stats.getAverage();
        maxServiceTimeMin = stats.getMax();
        List<Double> times = customers.stream().map(Customer::getServiceTime).toList();
        stdDevServiceTimeMin = stdDev(times, avgServiceTimeMin);
        serviceTimeHistogram = buildHistogram(times, 1, 30);
    }

    private static List<LaneStats> buildLaneStatsList(Collection<CheckoutLane> lanes, SimulationSettings settings) {
        return lanes.stream().map(lane -> toLaneStats(lane, settings)).toList();
    }

    private static LaneStats toLaneStats(CheckoutLane lane, SimulationSettings settings) {
        LaneStats ls = new LaneStats();
        ls.setId(lane.getId());
        ls.setName(lane.getName());
        ls.setType(lane.getType().name());
        ls.setCustomersServed(lane.getCustomersServed());
        ls.setAvgServiceTime(
                lane.getCustomersServed() > 0 ? lane.getTotalServiceTime() / lane.getCustomersServed() : 0);
        ls.setUtilization(Math.min(1.0, settings.getSimulationDuration() > 0
                ? lane.getTotalBusyTime() / settings.getSimulationDuration()
                : 0));
        ls.setDisruptionCount(lane.getDisruptionCount());
        return ls;
    }

    private static Map<String, Integer> buildDisruptionCounts(List<EventLogEntry> logs) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (DisruptionType dt : DisruptionType.values())
            counts.put(dt.getPolishLabel(), 0);
        logs.stream()
                .filter(e -> e.getDisruptionType() != null && e.getEventType() == EventType.DISRUPTION_START)
                .forEach(e -> increaseDisruptionCounter(counts, e));
        return counts;
    }

    private static void increaseDisruptionCounter(Map<String, Integer> counts, EventLogEntry entry) {
        String key = entry.getDisruptionType().getPolishLabel();
        Integer currentValue = counts.get(key);
        counts.put(key, currentValue == null ? 1 : currentValue + 1);
    }

    private static int[] buildThroughput(List<Customer> customers, SimulationSettings settings) {
        int segments = (int) Math.ceil(settings.getSimulationDuration() / 30.0);
        int[] segments2 = new int[segments];
        for (Customer c : customers) {
            int seg = (int) (c.getServiceEndTime() / 30.0);
            if (seg < segments)
                segments2[seg]++;
        }
        return segments2;
    }

    private static List<String> buildRecommendations(SimulationResult r, Collection<CheckoutLane> lanes) {
        List<String> recs = new ArrayList<>();
        if (r.avgWaitTimeMin > 10)
            recs.add("Średni czas oczekiwania " + String.format("%.1f", r.avgWaitTimeMin)
                    + " min — rozważ dodatkową kasę w godzinach szczytu.");
        if (lanes.stream().anyMatch(l -> l.getTotalBusyTime() / Math.max(1, l.getCustomersServed()) > 0.85))
            recs.add("Jedno lub więcej stanowisk pracuje z obciążeniem >85%.");
        if (r.totalDisruptions > 20)
            recs.add("Zarejestrowano " + r.totalDisruptions + " zakłóceń — zalecany przegląd techniczny.");
        if (r.correlationItemsVsServiceTime > 0.7)
            recs.add("Silna korelacja (r=" + String.format("%.2f", r.correlationItemsVsServiceTime)
                    + ") artykuły↔czas obsługi.");
        if (recs.isEmpty())
            recs.add("System działa sprawnie — brak krytycznych nieprawidłowości.");
        return recs;
    }

    private static int[] buildHistogram(List<Double> values, double bucket, int buckets) {
        int[] hist = new int[buckets];
        for (double v : values) {
            int idx = (int) (v / bucket);
            if (idx < buckets)
                hist[idx]++;
        }
        return hist;
    }

    private static double stdDev(List<Double> values, double mean) {
        return Math.sqrt(values.stream().mapToDouble(v -> Math.pow(v - mean, 2)).average().orElse(0));
    }

    private static double pearsonCorrelation(double[] x, double[] y) {
        int n = Math.min(x.length, y.length);
        if (n < 2)
            return 0;
        double sumX = 0;
        double sumY = 0;
        double sumXY = 0;
        double sumX2 = 0;
        double sumY2 = 0;
        for (int i = 0; i < n; i++) {
            sumX += x[i];
            sumY += y[i];
            sumXY += x[i] * y[i];
            sumX2 += x[i] * x[i];
            sumY2 += y[i] * y[i];
        }
        double num = n * sumXY - sumX * sumY;
        double den = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
        return den == 0 ? 0 : num / den;
    }
}
