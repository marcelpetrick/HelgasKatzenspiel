// @vitest-environment happy-dom
// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, find, outline, texts } from '../support/page';
import { Game } from '../../src/core/game';
import type { World } from '../../src/render/world';
import { Hud } from '../../src/ui/hud';

let game: Game;
let page: HTMLElement;
let hud: Hud;
let newGame: ReturnType<typeof vi.fn<() => void>>;
/** Cats the camera does not see. */
let unseen: number[];

/** A scene that shows every cat 100 pixels to the right of the one before. */
const world = {
  catTop: (id: number) => ({ id }),
  project: ({ id }: { id: number }) => ({ x: 100 * id, y: 50, visible: !unseen.includes(id) }),
} as unknown as World;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  unseen = [];
  game = new Game();
  game.cats.splice(3);
  Object.assign(game.cats[0], { name: 'Mimi', x: 50, z: 0, place: 'garden', mood: 'sit' });
  Object.assign(game.cats[1], { name: 'Minka', x: 90, z: 0, place: 'garden', mood: 'happy', growth: 0.6 });
  Object.assign(game.cats[2], { name: 'Felix', x: 2010, z: 0, place: 'house', mood: 'sit' });
  Object.assign(game.girl, { x: 40, z: 0 });
  page = document.createElement('div');
  document.body.replaceChildren(page);
  newGame = vi.fn<() => void>();
  hud = new Hud(page, game, newGame);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const where = () => texts(page, '.panel-sub')[0];
const supplies = () => [...page.querySelectorAll('.supply')].map((s) => `${s.className}: ${[...s.children].map((c) => c.textContent).join(' ')}`);
const tag = (name: string) => [...page.querySelectorAll<HTMLElement>('.cat-tag')].find((t) => t.textContent === name);

describe('the overlay', () => {
  it('has the counters, the keys and the supplies', () => {
    hud.update(world);
    expect(outline(page)).toMatchSnapshot();
  });

  it('hides the keys and shows them again', () => {
    const help = find(page, '.help');
    hud.toggleHelp();
    expect(help.className).toBe('panel help hidden');
    hud.toggleHelp();
    expect(help.className).toBe('panel help');
  });

  it('starts a new game with its button, which then lets go of the keyboard', () => {
    const reset = button(page, '🔄 Neues Spiel');
    reset.focus();
    expect(document.activeElement).toBe(reset);
    reset.click();
    expect(newGame).toHaveBeenCalledOnce();
    expect(document.activeElement).not.toBe(reset);
  });

  it('shows a message for 3 seconds, and a second one for its full time', () => {
    const toast = find(page, '.toast');
    hud.say('Hallo!');
    expect([toast.textContent, toast.className]).toEqual(['Hallo!', 'toast show']);
    vi.advanceTimersByTime(2000);
    hud.say('Noch was!');
    vi.advanceTimersByTime(2999);
    expect([toast.textContent, toast.className]).toEqual(['Noch was!', 'toast show']);
    vi.advanceTimersByTime(1);
    expect(toast.className).toBe('toast');
  });
});

describe('the counters', () => {
  it('jump when they change, and only then', () => {
    const counters = () => [...page.querySelectorAll('.counter')].map((c) => `${c.textContent} ${c.className}`);
    game.hearts = 4;
    game.earn(12);
    hud.update(world);
    expect(counters()).toEqual(['4 counter', '12 counter']);
    // The jump starts one picture later, so that it starts again each time.
    vi.advanceTimersToNextFrame();
    expect(counters()).toEqual(['4 counter bump', '12 counter bump']);
    game.hearts = 5;
    hud.update(world);
    expect(counters()).toEqual(['5 counter', '12 counter bump']);
    vi.advanceTimersToNextFrame();
    game.earn(1);
    hud.update(world);
    expect(counters()).toEqual(['5 counter bump', '13 counter']);
  });

  it('say where she is and how many cats there are', () => {
    const at = (place: 'garden' | 'house' | 'shop', x: number) => {
      Object.assign(game.girl, { place, x });
      hud.update(world);
      return where();
    };
    expect(at('garden', 40)).toBe('Im Garten · 3 Katzen');
    expect(at('shop', 3012)).toBe('Im Katzenladen · 3 Katzen');
    expect(at('house', 2000)).toBe('Im Haus · Küche · 3 Katzen');
    expect(at('house', 2016.9)).toBe('Im Haus · Küche · 3 Katzen');
    expect(at('house', 2017)).toBe('Im Haus · Flur · 3 Katzen');
    expect(at('house', 2030)).toBe('Im Haus · Bad · 3 Katzen');
    game.cats.splice(1);
    expect(at('house', 2045)).toBe('Im Haus · Schlafzimmer · 1 Katze');
  });
});

describe('the supplies', () => {
  it('show what is there and grey out what is not', () => {
    hud.update(world);
    expect(supplies()).toEqual([
      'supply empty: 1 🥫 Futter ×0',
      'supply empty: 4 🥛 Milch ×0',
      'supply empty: 2 🐟 Leckerli ×0',
      'supply empty: 3 🧶 Spielzeug ×0',
    ]);
    Object.assign(game.wardrobe.supplies, { food: 1, milk: 2, treat: 3 });
    hud.update(world);
    expect(supplies()).toEqual(['supply: 1 🥫 Futter ×1', 'supply: 4 🥛 Milch ×2', 'supply: 2 🐟 Leckerli ×3', 'supply empty: 3 🧶 Spielzeug ×0']);
  });

  it('count the toys still in her hand, and have the feather and the backpack once she owns them', () => {
    game.wardrobe.toys.push('yarn', 'mouse');
    hud.update(world);
    expect(supplies()[3]).toBe('supply: 3 🧶 Spielzeug ×2');
    game.pushToy({ kind: 'yarn', x: 0, z: 0, place: 'garden' });
    hud.update(world);
    expect(supplies()[3]).toBe('supply: 3 🧶 Spielzeug ×1');
    game.wardrobe.toys.push('feather');
    game.wardrobe.wearBackpack = true;
    game.girl.backpack.push(0);
    hud.update(world);
    expect(supplies().slice(3)).toEqual(['supply: 3 🧶 Spielzeug ×1', 'supply: 5 🪶 Federwedel', 'supply: R 🎒 Rucksack 1/3']);
  });

  it('are only drawn again when something changed', () => {
    hud.update(world);
    const first = find(page, '.supply');
    hud.update(world);
    expect(find(page, '.supply')).toBe(first);
    game.wardrobe.supplies.treat++;
    hud.update(world);
    expect(find(page, '.supply')).not.toBe(first);
  });
});

describe('hide-and-seek', () => {
  it('counts the cats found while she is looking for them', () => {
    const badge = find(page, '.seek-badge');
    const shown = () => [badge.textContent, badge.style.display];
    expect(shown()).toEqual(['', 'none']);
    game.seek = { phase: 'count', timer: 3, cats: [0, 1], found: [] };
    hud.update(world);
    expect(badge.style.display).toBe('none');
    game.seek = { phase: 'seek', timer: 0, cats: [0, 1], found: [1] };
    hud.update(world);
    expect(shown()).toEqual(['🙈 Verstecken: 1 von 2 gefunden', '']);
    game.seek = null;
    hud.update(world);
    expect(badge.style.display).toBe('none');
  });
});

describe('the name tags', () => {
  it('float over the cats in the same place, below the panels', () => {
    hud.update(world);
    expect(tag('Mimi')!.style.transform).toBe('translate(0px, 50px) translate(-50%, -100%)');
    expect(tag('Minka')!.style.transform).toBe('translate(100px, 50px) translate(-50%, -100%)');
    expect([tag('Mimi')!.style.display, tag('Felix')]).toEqual(['', undefined]);
    expect(page.lastElementChild!.className).toBe('panel seek-badge');
    expect(page.firstElementChild!.className).toContain('cat-tag');
  });

  it('show who is near, happy or still small', () => {
    hud.update(world);
    expect([tag('Mimi')!.className, tag('Minka')!.className]).toEqual(['cat-tag', 'cat-tag happy kitten']);
    game.girl.x = 50;
    game.girl.y = game.cats[0].y;
    Object.assign(game.cats[1], { mood: 'sit', growth: 1 });
    hud.update(world);
    expect([tag('Mimi')!.className, tag('Minka')!.className]).toEqual(['cat-tag near', 'cat-tag']);
  });

  it('disappear out of sight, in her arms and in the backpack', () => {
    const mimi = game.cats[0];
    hud.update(world);
    const shown = () => {
      hud.update(world);
      return tag('Mimi')!.style.display;
    };
    unseen = [mimi.id];
    expect(shown()).toBe('none');
    unseen = [];
    expect(shown()).toBe('');
    mimi.mood = 'carried';
    expect(shown()).toBe('none');
    mimi.mood = 'backpack';
    expect(shown()).toBe('none');
    mimi.mood = 'sit';
    mimi.place = 'house';
    expect(shown()).toBe('none');
  });

  it('follow a new name and go with the cat', () => {
    hud.update(world);
    game.cats[0].name = 'Frau Mimi';
    hud.update(world);
    expect([tag('Mimi') === undefined, tag('Frau Mimi') === undefined]).toEqual([true, false]);
    game.cats.splice(0, 1);
    hud.update(world);
    expect(texts(page, '.cat-tag').sort()).toEqual(['', 'Minka']);
  });
});

describe('the hint', () => {
  it('says what Enter would do, and disappears when that is nothing', () => {
    const hint = find(page, '.prompt');
    hud.update(world);
    expect([hint.className, hint.textContent]).toEqual(['prompt', '']);
    Object.assign(game.girl, { x: 50, y: game.cats[0].y });
    hud.update(world);
    expect([hint.className, hint.textContent]).toEqual(['prompt show', 'Enter: Mimi streicheln 💕 · N: hochnehmen']);
    game.girl.carrying = 1;
    hud.update(world);
    expect(hint.textContent).toBe('Enter: Mimi streicheln 💕');
    game.girl.carrying = null;
    game.girl.x = 40;
    hud.update(world);
    expect(hint.className).toBe('prompt');
    Object.assign(game.girl, { place: 'house', x: 2013, y: 0, z: 0 });
    game.meal = 'kakao';
    game.cats.splice(0);
    hud.update(world);
    expect(hint.textContent).toBe('Enter: Heißer Kakao trinken ☕');
  });
});
