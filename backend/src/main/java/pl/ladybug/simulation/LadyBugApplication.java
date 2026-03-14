package pl.ladybug.simulation;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;

@SpringBootApplication
@EnableAsync
public class LadyBugApplication {

    public static void main(String[] args) {
        SpringApplication.run(LadyBugApplication.class, args);
    }
}
