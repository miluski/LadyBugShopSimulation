package pl.ladybug.simulation.replay;

import java.io.File;
import java.io.IOException;
import java.util.List;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import pl.ladybug.simulation.snapshot.StateSnapshot;

@Component
@RequiredArgsConstructor
@Slf4j
@SuppressWarnings("java:S115")
public class ReplayExporter {

    private static final String replayFile = System.getProperty("java.io.tmpdir") + "/ladybug-replay.json";

    private final ObjectMapper objectMapper;

    public void export(List<StateSnapshot> snapshots) {
        try {
            objectMapper.writeValue(new File(replayFile), snapshots);
            log.info("Replay exported to {}", replayFile);
        } catch (IOException e) {
            log.error("Failed to export replay: {}", e.getMessage());
        }
    }

    public File getReplayFile() {
        return new File(replayFile);
    }
}
