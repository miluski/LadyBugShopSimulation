package pl.ladybug.simulation.engine;

import java.util.Random;

public final class Distributions {

    private Distributions() {
    }

    public static double nextInterArrival(Random rng, double ratePerMinute) {
        double burstFactor = 0.55 + rng.nextDouble() * 1.10;
        double effectiveRate = Math.max(0.05, ratePerMinute * burstFactor);
        return -Math.log(1.0 - rng.nextDouble()) / effectiveRate;
    }

    public static int nextItemCount(Random rng) {
        double u = rng.nextDouble();
        if (u < 0.45)
            return rng.nextInt(8) + 1;
        if (u < 0.80)
            return rng.nextInt(14) + 9;
        return rng.nextInt(28) + 18;
    }

    public static double nextServiceTime(Random rng, int items, double meanPerItem, double stdPerItem) {
        double totalSeconds = 0;
        for (int i = 0; i < items; i++) {
            totalSeconds += Math.max(0.1, meanPerItem + stdPerItem * rng.nextGaussian());
        }
        double overhead = serviceOverheadSeconds(rng);
        return (totalSeconds + overhead) / 60.0;
    }

    private static double serviceOverheadSeconds(Random rng) {
        double base = Math.min(-Math.log(1.0 - rng.nextDouble()) * 75.0, 300.0);
        double payment = 10.0 + rng.nextDouble() * 35.0;
        double spike = rng.nextDouble() < 0.08 ? 45.0 + rng.nextDouble() * 95.0 : 0.0;
        return base + payment + spike;
    }

    public static double nextDisruptionDuration(Random rng, int minMin, int maxMin) {
        return minMin + rng.nextDouble() * (maxMin - minMin);
    }

    public static double nextExponential(Random rng, double mean) {
        return -Math.log(1.0 - rng.nextDouble()) * mean;
    }
}
