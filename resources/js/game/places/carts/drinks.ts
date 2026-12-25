import { drinkCup } from '../drink-cup.ts';
import { MILK } from '../palette.ts';
import { makeCart } from './cart.ts';

const BLUE = '#3fa7c9';

export const drinksCart = makeCart({
    name: 'Drink',
    colors: [BLUE, MILK],
    topper: (kit) => drinkCup(kit, 0.85, 0.32, BLUE),
    wares(kit) {
        ['#ff8a4a', '#5a9e5c', '#e8506a', '#ffd04a'].forEach((color, i) => {
            kit.at([-0.5 + i * 0.19, 0, 0.03], () => drinkCup(kit, 0.19, 0.07, color));
        });
    },
});
