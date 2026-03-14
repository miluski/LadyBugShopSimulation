package pl.ladybug.simulation.replay;

import java.util.List;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import pl.ladybug.simulation.engine.SimulationEngine;
import pl.ladybug.simulation.engine.SimulationResult;
import pl.ladybug.simulation.settings.SimulationSettings;
import pl.ladybug.simulation.snapshot.StateSnapshot;

@Service
@RequiredArgsConstructor
@Slf4j
@SuppressWarnings("java:S115")
public class ReplayService {

    private static final String topicResult = "/topic/simulation/result";
    private static final String topicPhase = "/topic/simulation/phase";

    private final SimpMessagingTemplate messaging;
    private final ReplayExporter exporter;

    private final AtomicBoolean running = new AtomicBoolean(false);
    private final AtomicBoolean stopFlag = new AtomicBoolean(false);
    private final AtomicReference<SimulationResult> lastResult = new AtomicReference<>();
    private final AtomicReference<StateSnapshot> liveSnapshot = new AtomicReference<>();

    @Async("simulationExecutor")
    public void start(SimulationSettings settings) {
        if (running.getAndSet(true))
            return;
        stopFlag.set(false);
        lastResult.set(null);
        liveSnapshot.set(null);
        try {
            broadcast(topicPhase, "COMPUTING");
            SimulationEngine engine = new SimulationEngine(settings, liveSnapshot::set);
            SimulationResult result = engine.run();
            List<StateSnapshot> snapshots = engine.getSnapshots();
            lastResult.set(result);
            exporter.export(snapshots);
            broadcast(topicPhase, "COMPLETED");
            broadcast(topicResult, result);
        } catch (Exception e) {
            log.error("Simulation error: {}", e.getMessage(), e);
        } finally {
            running.set(false);
        }
    }

    public void stop() {
        stopFlag.set(true);
    }

    public boolean isRunning() {
        return running.get();
    }

    public SimulationResult getLastResult() {
        return lastResult.get();
    }

    public StateSnapshot getLiveSnapshot() {
        return liveSnapshot.get();
    }

    private void broadcast(String topic, Object payload) {
        String resolvedTopic = Objects.requireNonNull(topic);
        Object resolvedPayload = Objects.requireNonNull(payload);
        messaging.convertAndSend(resolvedTopic, resolvedPayload);
    }
}
