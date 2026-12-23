package dev.orderhub.common;

import java.util.HashMap;
import java.util.Map;

/** Produces readable, sequential identifiers such as ORD-0001, one sequence per prefix. */
public final class IdGenerator {

    private final Map<String, Integer> sequences = new HashMap<>();

    public String next(String prefix) {
        int value = sequences.merge(prefix, 1, Integer::sum);
        return String.format("%s-%04d", prefix, value);
    }
}
