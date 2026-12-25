// Small slow changes that keep people from moving like machines.

/** Wanders between -1 and 1, about `frequency` radians a second. A different `offset` gives a wobble of its own. */
export const wobble = (time: number, frequency: number, offset: number): number => (
    Math.sin(time * frequency + offset) * 0.6 + Math.sin(time * frequency * 1.73 + offset * 2.1) * 0.4
);
