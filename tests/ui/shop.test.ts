// @vitest-environment happy-dom
// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, find, outline, texts } from '../support/page';
import { Game } from '../../src/core/game';
import { ShopMenu } from '../../src/ui/shop';

let game: Game;
let page: HTMLElement;
let shop: ShopMenu;
let happened: ReturnType<typeof vi.fn<(action: string, detail?: string) => void>>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  game = new Game();
  game.wardrobe.money = 5;
  page = document.createElement('div');
  document.body.replaceChildren(page);
  happened = vi.fn<(action: string, detail?: string) => void>();
  shop = new ShopMenu(page, game, happened);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const root = () => page.children[0] as HTMLElement;
/** Is the shop open, for the game and for the eye? */
const open = () => [shop.isOpen, root().classList.contains('open')];
const card = (name: string): Element => {
  const found = [...page.querySelectorAll('.shop-item')].filter((c) => texts(c, '.shop-name')[0] === name);
  if (found.length !== 1) throw new Error(`${found.length} cards for ${name}`);
  return found[0];
};
/** Everything on a card in one line: how it looks, what it says, and what its button says. */
const line = (c: Element): string => {
  const b = find(c, 'button') as HTMLButtonElement;
  const icon = find(c, '.shop-icon');
  return [
    ...[c.className, icon.textContent || `${icon.className} ${icon.style.background}`, ...texts(c, '.shop-name'), ...texts(c, '.shop-desc')],
    ...[...texts(c, '.shop-price'), `[${b.textContent}]${b.disabled ? ' (disabled)' : ''}`],
  ].join(' | ');
};
/** The whole page of the shop, one line for each card, heading and hint. */
const offers = () =>
  [...page.querySelectorAll('.shop-body > *')].flatMap((e) => (e.className === 'shop-grid' ? [...e.children].map(line) : [`${e.tagName} ${e.textContent}`]));
const press = (name: string) => {
  find(card(name), 'button').click();
};
const toast = () => [find(page, '.shop-toast').className, find(page, '.shop-toast').textContent];

describe('the shop window', () => {
  it('is closed at first and shows the money and four pages when open', () => {
    expect(open()).toEqual([false, false]);
    shop.toggle();
    expect(open()).toEqual([true, true]);
    find(page, '.shop-body').replaceChildren();
    expect(outline(root())).toMatchSnapshot();
  });

  it.each([
    ['clothes', '👗 Kleidung'],
    ['cats', '🐱 Für Katzen'],
    ['kitchen', '🍅 Küche'],
    ['deco', '🏠 Deko'],
  ] as const)('sells on the page %s', (tab, label) => {
    // From the shelf in the shop, and with the button above.
    shop.open('shop', tab);
    expect(texts(page, '.shop-tab.active')).toEqual([label]);
    const fromShelf = offers();
    expect(fromShelf).toMatchSnapshot();
    button(page, tab === 'deco' ? '🍅 Küche' : '🏠 Deko').click();
    expect(offers()).not.toEqual(fromShelf);
    button(page, label).click();
    expect(texts(page, '.shop-tab.active')).toEqual([label]);
    expect(offers()).toEqual(fromShelf);
  });

  it('comes back to the page she looked at last', () => {
    shop.open('shop', 'deco');
    shop.close();
    shop.open();
    expect(texts(page, '.shop-tab.active')).toEqual(['🏠 Deko']);
  });

  it('closes with its button, the key, or a click beside the card, not on it', () => {
    shop.toggle();
    find(page, '.shop-card').click();
    expect(open()).toEqual([true, true]);
    root().click();
    expect(open()).toEqual([false, false]);
    shop.toggle();
    shop.toggle();
    expect(open()).toEqual([false, false]);
    shop.open();
    button(page, 'Schließen (Esc)').click();
    expect(open()).toEqual([false, false]);
  });
});

describe('the wardrobe at home', () => {
  it('shows only her own clothes, also when she last looked at something else', () => {
    const head = () => [...texts(page, 'h2'), find(page, '.shop-tabs').style.display];
    shop.open('shop', 'deco');
    shop.open('wardrobe');
    expect(head()).toEqual(['👗 Anziehschrank', 'none']);
    expect(offers()).toMatchSnapshot();
    shop.open('shop');
    expect(head()).toEqual(['🛍️ Katzenladen', '']);
  });

  it('has the backpack once she owns one', () => {
    game.wardrobe.gear.push('backpack');
    shop.open('wardrobe');
    expect(offers().slice(-2)).toEqual(['H3 Rucksack', 'shop-item | 🎒 | Rucksack | Taste R: bis zu 3 Katzen einpacken | 🪙 10 | [Anziehen]']);
  });
});

describe('buying', () => {
  it('puts new clothes on, says so for 2.2 seconds, and changes them back', () => {
    shop.open();
    press('Himmelblaues Shirt');
    expect([game.wardrobe.outfit.top, game.wardrobe.money]).toEqual(['top-himmel', 2]);
    expect(texts(page, '.shop-money')).toEqual(['🪙 2 Münzen']);
    expect(line(card('Himmelblaues Shirt'))).toBe('shop-item worn | shop-icon swatch #6ec6ff | Himmelblaues Shirt | 🪙 3 | [Angezogen ✓] (disabled)');
    expect(line(card('Rosa Shirt'))).toBe('shop-item | shop-icon swatch #ff7eb6 | Rosa Shirt | gratis | [Anziehen]');
    expect(toast()).toEqual(['shop-toast show', 'Himmelblaues Shirt gekauft! 🎉']);
    vi.advanceTimersByTime(2199);
    expect(toast()[0]).toBe('shop-toast show');
    vi.advanceTimersByTime(1);
    expect(toast()[0]).toBe('shop-toast');
    press('Rosa Shirt');
    expect([game.wardrobe.outfit.top, game.wardrobe.money]).toEqual(['top-rosa', 2]);
    expect(happened.mock.calls).toEqual([['bought'], ['wear']]);
    expect(toast()[0]).toBe('shop-toast');
  });

  it('shows a second message for its full time', () => {
    shop.open();
    press('Himmelblaues Shirt');
    vi.advanceTimersByTime(2000);
    press('Roter Haarreif');
    vi.advanceTimersByTime(2000);
    expect(toast()).toEqual(['shop-toast show', 'Roter Haarreif gekauft! 🎉']);
  });

  it('says when the money is not enough, and sells nothing', () => {
    shop.open();
    expect(card('Jeansrock').className).toBe('shop-item poor');
    // Exactly enough is enough.
    expect(card('Lila Pulli').className).toBe('shop-item');
    press('Jeansrock');
    expect(toast()).toEqual(['shop-toast bad show', 'Dafür reichen deine Münzen noch nicht. Streichle mehr Katzen! 💕']);
    expect(happened.mock.calls).toEqual([['poor']]);
    expect([game.wardrobe.money, game.wardrobe.owned.includes('skirt-jeans')]).toEqual([5, false]);
    press('Lila Pulli');
    expect(toast()[0]).toBe('shop-toast show');
  });

  it('counts food for the cats and for the kitchen, and sells toys and decorations once', () => {
    game.wardrobe.money = 30;
    shop.open('shop', 'cats');
    press('Katzenfutter');
    press('Katzenfutter');
    press('Wollknäuel');
    expect(line(card('Katzenfutter'))).toBe('shop-item | 🥫 | Katzenfutter | Drei Portionen mit je drei Herzen | Im Schrank: 2 | 🪙 2 | [Kaufen]');
    expect(line(card('Wollknäuel'))).toBe('shop-item | 🧶 | Wollknäuel | Werfen, und die Katzen rennen hinterher | 🪙 5 | [Hast du schon ✓] (disabled)');
    shop.open('shop', 'kitchen');
    press('Tomate');
    expect(line(card('Tomate'))).toBe('shop-item | 🍅 | Tomate | Rot und saftig | Im Schrank: 1 | 🪙 1 | [Kaufen]');
    shop.open('shop', 'deco');
    press('Kuschelkissen');
    expect(line(card('Kuschelkissen'))).toBe('shop-item | 🛋️ | Kuschelkissen | Weiche Kissen im Flur | 🪙 4 | [Hast du schon ✓] (disabled)');
    expect(game.wardrobe.money).toBe(16);
  });

  it('puts the backpack on and takes it off again', () => {
    game.wardrobe.money = 10;
    shop.open('shop', 'cats');
    press('Rucksack');
    expect(line(card('Rucksack'))).toBe('shop-item worn | 🎒 | Rucksack | Taste R: bis zu 3 Katzen einpacken | 🪙 10 | [Ausziehen]');
    press('Rucksack');
    expect([game.wardrobe.wearBackpack, card('Rucksack').className]).toEqual([false, 'shop-item']);
    press('Rucksack');
    expect(game.wardrobe.wearBackpack).toBe(true);
    expect(happened.mock.calls).toEqual([['bought'], ['wear'], ['wear']]);
  });
});

describe('a new cat', () => {
  const PRICE = 100;

  it('moves in for its price', () => {
    game.wardrobe.money = PRICE;
    const before = game.cats.length;
    shop.open('shop', 'cats');
    expect(card('Neue Katze').className).toBe('shop-item');
    press('Neue Katze');
    const cat = game.cats.at(-1)!;
    expect(game.cats).toHaveLength(before + 1);
    expect(toast()).toEqual(['shop-toast show', `${cat.name} wohnt jetzt bei dir! 🎉`]);
    expect(happened.mock.calls).toEqual([['newCat', cat.name]]);
    expect(texts(page, '.shop-money')).toEqual(['🪙 0 Münzen']);
  });

  it('is marked and stays when it costs too much', () => {
    game.wardrobe.money = PRICE - 1;
    shop.open('shop', 'cats');
    expect(card('Neue Katze').className).toBe('shop-item poor');
    press('Neue Katze');
    expect(toast()).toEqual(['shop-toast bad show', 'Dafür reichen deine Münzen noch nicht. Streichle mehr Katzen! 💕']);
    expect(happened.mock.calls).toEqual([['poor']]);
  });

  it('has no room any more when the house is full', () => {
    game.wardrobe.money = 10_000;
    while (game.buyCat());
    const full = game.cats.length;
    shop.open('shop', 'cats');
    press('Neue Katze');
    expect(game.cats).toHaveLength(full);
    expect(toast()).toEqual(['shop-toast bad show', 'Mehr Katzen passen gerade nicht ins Haus.']);
    expect(happened.mock.calls).toEqual([['full']]);
  });
});
