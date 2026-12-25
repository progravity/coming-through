// A paper cup with a lid and a straw, for the drinks cart and the drinks shop's roof.
import { MILK, RED } from './palette.ts';
import type { ShapeKit } from './shape-kit.ts';

export function drinkCup(kit: ShapeKit, height: number, radius: number, color: string): void {
    kit.spin([[0, 0], [radius * 0.72, 0], [radius * 0.75, 0.02 * height], [radius, height], [0, height]], { color, sides: 14 });
    // a white band round the middle
    kit.spin([[radius * 0.8, height * 0.32], [radius * 0.85, height * 0.33], [radius * 0.95, height * 0.66], [radius * 0.92, height * 0.67]], { color: MILK, sides: 14 });
    kit.spin([[radius * 0.98, height * 0.98], [radius * 1.1, height], [radius * 1.1, height * 1.05], [radius * 0.9, height * 1.1], [0, height * 1.12]], { color: MILK, sides: 14 });
    kit.tube(
        [[0, height * 0.9, 0], [radius * 0.15, height * 1.35, 0], [radius * 0.5, height * 1.6, 0], [radius * 0.85, height * 1.62, 0]],
        radius * 0.1,
        { color: RED, steps: 10, sides: 7 },
    );
}
