package pl.ladybug.simulation.api;

import java.io.File;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import lombok.RequiredArgsConstructor;
import pl.ladybug.simulation.engine.SimulationResult;
import pl.ladybug.simulation.replay.ReplayExporter;
import pl.ladybug.simulation.replay.ReplayService;
import pl.ladybug.simulation.settings.SimulationSettings;
import pl.ladybug.simulation.snapshot.StateSnapshot;

@RestController
@RequestMapping("/api/simulation")
@RequiredArgsConstructor
public class SimulationController {

    private final ReplayService replayService;
    private final ReplayExporter replayExporter;

    @PostMapping("/start")
    public ResponseEntity<Map<String, String>> start(@RequestBody(required = false) SimulationSettings settings) {
        if (replayService.isRunning()) {
            return ResponseEntity.badRequest().body(statusResponse("ERROR", "message", "Symulacja już trwa"));
        }
        replayService.start(settings != null ? settings : new SimulationSettings());
        return ResponseEntity.ok(statusResponse("STARTED"));
    }

    @PostMapping("/stop")
    public ResponseEntity<Map<String, String>> stop() {
        replayService.stop();
        return ResponseEntity.ok(statusResponse("STOPPING"));
    }

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> status() {
        return ResponseEntity.ok(Map.of(
                "running", replayService.isRunning(),
                "hasResult", replayService.getLastResult() != null));
    }

    @GetMapping("/live")
    public ResponseEntity<StateSnapshot> liveSnapshot() {
        StateSnapshot snapshot = replayService.getLiveSnapshot();
        Optional<StateSnapshot> live = Objects.requireNonNull(Optional.ofNullable(snapshot));
        return ResponseEntity.of(live);
    }

    @GetMapping("/result")
    public ResponseEntity<SimulationResult> result() {
        SimulationResult res = replayService.getLastResult();
        Optional<SimulationResult> result = Objects.requireNonNull(Optional.ofNullable(res));
        return ResponseEntity.of(result);
    }

    @GetMapping("/replay")
    public ResponseEntity<Resource> downloadReplay() {
        File replayFile = Objects.requireNonNull(replayExporter.getReplayFile());
        Resource resource = new FileSystemResource(replayFile);
        if (!resource.exists())
            return ResponseEntity.noContent().build();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"ladybug-replay.json\"")
                .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                .body(resource);
    }

    private Map<String, String> statusResponse(String status) {
        return Map.of("status", status);
    }

    private Map<String, String> statusResponse(String status, String key, String value) {
        return Map.of("status", status, key, value);
    }
}
