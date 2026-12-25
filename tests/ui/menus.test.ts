// @vitest-environment happy-dom
// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** The menus for cats, cooking, the figure and school, read and pressed the way a player does. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { button, find, outline, press, texts } from '../support/page';
import { Game } from '../../src/core/game';
import { CatsMenu } from '../../src/ui/catsMenu';
import { CookMenu } from '../../src/ui/cookMenu';
import { FigureMenu } from '../../src/ui/figureMenu';
import { type SchoolEvent, SchoolMenu } from '../../src/ui/schoolMenu';

let game: Game;
let page: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ now: 12_345 });
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  game = new Game();
  page = document.createElement('div');
  document.body.replaceChildren(page);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const root = () => page.children[0] as HTMLElement;
/** Is the menu open, for the game and for the eye? */
const open = (menu: { isOpen: boolean }) => [menu.isOpen, root().classList.contains('open')];
const active = () => texts(page, '.active');
const titles = () => [...page.querySelectorAll<HTMLElement>('.active')].map((b) => b.title);

function change(input: Element, value: string, type: 'change' | 'input'): void {
  (input as HTMLInputElement).value = value;
  input.dispatchEvent(new Event(type, { bubbles: true }));
}

describe('my cats', () => {
  let changed: ReturnType<typeof vi.fn<() => void>>;
  let menu: CatsMenu;

  beforeEach(() => {
    changed = vi.fn<() => void>();
    const [first, second] = game.cats;
    game.cats.splice(2);
    Object.assign(first, { name: 'Mimi', coat: 'orange', size: 1, growth: 1.25, love: 12, place: 'garden' });
    Object.assign(second, { name: 'Krümel', coat: 'grau', size: 0.7, growth: 0.75, love: 3, place: 'house' });
    menu = new CatsMenu(page, game, changed);
  });

  it('has a row for every cat: name, how it is, colours and size', () => {
    expect(open(menu)).toEqual([false, false]);
    menu.toggle();
    expect(open(menu)).toEqual([true, true]);
    expect(outline(root())).toMatchSnapshot();
  });

  it('says how much a cat has grown only when it has', () => {
    const seen = (growth: number) => {
      game.cats[0].growth = growth;
      menu.open();
      return texts(page, '.cat-info')[0];
    };
    expect(seen(1)).toBe('im Garten 🌳 · 12 Herzen bekommen');
    expect(seen(0.5)).toBe('Katzenbaby · 0 % gewachsen · im Garten 🌳 · 12 Herzen bekommen');
    expect(seen(0.6)).toBe('Katzenbaby · 20 % gewachsen · im Garten 🌳 · 12 Herzen bekommen');
    expect(seen(1.1)).toBe('im Garten 🌳 · 12 Herzen bekommen · vom Streicheln und Füttern 10 % größer geworden 🌱');
  });

  it('gives a cat a new name, tidied up, and never an empty one', () => {
    menu.open();
    const name = find(page, 'input.cat-name') as HTMLInputElement;
    change(name, '  Frau   Mimi  ', 'change');
    expect([game.cats[0].name, name.value]).toEqual(['Frau Mimi', 'Frau Mimi']);
    change(name, '   ', 'change');
    expect([game.cats[0].name, name.value]).toEqual(['Frau Mimi', 'Frau Mimi']);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(game.cats[1].name).toBe('Krümel');
  });

  it('gives a cat a new colour and marks it', () => {
    menu.open();
    expect(titles()).toEqual(['Orange', 'Grau']);
    find(page, 'button[title="Dreifarbig"]').click();
    expect(game.cats.map((c) => c.coat)).toEqual(['dreifarbig', 'grau']);
    expect(titles()).toEqual(['Dreifarbig', 'Grau']);
    expect(changed).toHaveBeenCalledOnce();
  });

  it('makes a cat bigger and says so at once', () => {
    menu.open();
    change(page.querySelectorAll('.size-slider')[1], '1.5', 'input');
    expect(game.cats.map((c) => c.size)).toEqual([1, 1.5]);
    expect(texts(page, '.size-label')).toEqual(['mittel', 'riesig']);
    expect(changed).toHaveBeenCalledOnce();
  });

  it.each(['.cat-name', '.size-slider'])('keeps keys typed into %s away from the game, except Esc', (field) => {
    const heard: string[] = [];
    page.addEventListener('keydown', (e) => heard.push(e.key));
    menu.open();
    const input = find(page, field);
    press(input, 'KeyK', { key: 'k' });
    press(input, 'Escape', { key: 'Escape' });
    expect(heard).toEqual(['Escape']);
  });

  it('is done with a name after Enter, not after a letter', () => {
    menu.open();
    const name = find(page, '.cat-name');
    name.focus();
    press(name, 'KeyA', { key: 'a' });
    expect(document.activeElement).toBe(name);
    press(name, 'Enter', { key: 'Enter' });
    expect(document.activeElement).not.toBe(name);
  });

  it('closes with its button, the key, or a click beside the card, not on it', () => {
    menu.toggle();
    find(page, '.shop-card').click();
    expect(open(menu)).toEqual([true, true]);
    root().click();
    expect(open(menu)).toEqual([false, false]);
    menu.toggle();
    expect(open(menu)).toEqual([true, true]);
    menu.toggle();
    expect(open(menu)).toEqual([false, false]);
    menu.open();
    button(page, 'Fertig (Esc)').click();
    expect(open(menu)).toEqual([false, false]);
  });
});

describe('the stove', () => {
  let cooked: ReturnType<typeof vi.fn<(result: string) => void>>;
  let menu: CookMenu;

  beforeEach(() => {
    cooked = vi.fn<(result: string) => void>();
    menu = new CookMenu(page, game, cooked);
    Object.assign(game.wardrobe.pantry, { egg: 1, bread: 2, cheese: 1 });
    game.wardrobe.gear.push('pan');
  });

  it('shows every recipe with what it needs and what is there', () => {
    expect(open(menu)).toEqual([false, false]);
    menu.open();
    expect(open(menu)).toEqual([true, true]);
    expect(outline(root())).toMatchSnapshot();
  });

  it('ticks off the cutlery and the pot once they are bought', () => {
    game.wardrobe.gear = ['pot', 'cutlery'];
    menu.open();
    expect(texts(page, '.shop-desc').slice(0, 6)).toEqual([
      '1× Ei (1) · Bratpfanne ✗',
      'Besteck ✓',
      '2× Ei (1) · 1× Tomate (0) · 1× Lauch (0) · Bratpfanne ✗',
      'Besteck ✓',
      '1× Lauch (0) · 1× Tomate (0) · Kochtopf ✓',
      'Besteck ✓',
    ]);
  });

  it('cooks, uses up the food and closes', () => {
    menu.open();
    const bread = [...page.querySelectorAll('.shop-item')].find((c) => texts(c, '.shop-name')[0] === 'Käsebrot')!;
    button(bread, 'Kochen').click();
    expect(cooked.mock.calls).toEqual([['ok']]);
    expect(game.meal).toBe('kaesebrot');
    expect([game.wardrobe.pantry.bread, game.wardrobe.pantry.cheese]).toEqual([1, 0]);
    expect(open(menu)).toEqual([false, false]);
  });

  it('cooks nothing while a meal is still on the table', () => {
    game.meal = 'kakao';
    menu.open();
    expect([...page.querySelectorAll<HTMLButtonElement>('.shop-buy')].filter((b) => !b.disabled)).toEqual([]);
    // Too little food is still marked, a full table is not.
    expect(page.querySelectorAll('.poor')).toHaveLength(6);
    expect(texts(page, '.shop-hint')).toEqual(['Auf dem Tisch steht schon ein Essen. Iss es zuerst auf!']);
  });

  it('closes with its button', () => {
    menu.open();
    button(page, 'Fertig (Esc)').click();
    expect(open(menu)).toEqual([false, false]);
  });
});

describe('my figure', () => {
  let changed: ReturnType<typeof vi.fn<() => void>>;
  let menu: FigureMenu;

  beforeEach(() => {
    changed = vi.fn<() => void>();
    menu = new FigureMenu(page, game.wardrobe, changed);
  });

  it('shows all skins, hair and faces, with hers marked', () => {
    expect(open(menu)).toEqual([false, false]);
    menu.toggle();
    expect(open(menu)).toEqual([true, true]);
    expect(outline(root())).toMatchSnapshot();
  });

  it('changes her at once and marks the choice', () => {
    menu.open();
    find(page, 'button[title="Kakao"]').click();
    find(page, 'button[title="Rosa"]').click();
    for (const name of ['Dutt', 'Glitzeraugen', 'Katzenmund', 'Ohne Sommersprossen']) button(page, name).click();
    expect(game.wardrobe.look).toEqual({ skin: '#8d5a3b', hair: '#ff8fc8', hairStyle: 'dutt', eyes: 'glitzer', mouth: 'katze', freckles: true });
    expect(titles().slice(0, 2)).toEqual(['Kakao', 'Rosa']);
    expect(active().slice(2)).toEqual(['Dutt', 'Glitzeraugen', 'Katzenmund', 'Mit Sommersprossen ✓']);
    expect(changed).toHaveBeenCalledTimes(6);
    button(page, 'Mit Sommersprossen ✓').click();
    expect(game.wardrobe.look.freckles).toBe(false);
    expect(button(page, 'Ohne Sommersprossen').className).toBe('option-btn');
  });

  it('closes with its button or the key', () => {
    menu.toggle();
    menu.toggle();
    expect(open(menu)).toEqual([false, false]);
    menu.open();
    button(page, 'Fertig (Esc)').click();
    expect(open(menu)).toEqual([false, false]);
  });
});

describe('school', () => {
  let heard: SchoolEvent[];
  let menu: SchoolMenu;

  beforeEach(() => {
    heard = [];
    menu = new SchoolMenu(page, (e) => heard.push(e));
  });

  const progress = () => texts(page, '.school-progress')[0];
  const feedback = () => find(page, '.school-feedback');
  const answers = () => [...page.querySelectorAll<HTMLButtonElement>('.answer-btn')];
  const given = () => heard.filter((e) => e.type === 'answer');
  /** Which answer is right, counted from the left. */
  function rightOne(): number {
    const [a, op, b] = texts(page, '.school-sum')[0].split(' ');
    const result = op === '+' ? Number(a) + Number(b) : op === '−' ? Number(a) - Number(b) : Number(a) * Number(b);
    return answers().findIndex((x) => x.textContent === String(result));
  }
  function choose(level: string): void {
    page.querySelectorAll<HTMLElement>('.level-btn')[texts(page, '.level-name').indexOf(level)].click();
  }
  /** Answer one sum and wait for what comes next. */
  function answer(right: boolean): void {
    answers()[right ? rightOne() : (rightOne() + 1) % 4].click();
    vi.advanceTimersByTime(right ? 900 : 1700);
  }

  it('asks how hard it should be', () => {
    expect(open(menu)).toEqual([false, false]);
    menu.open();
    expect(open(menu)).toEqual([true, true]);
    expect(outline(root())).toMatchSnapshot();
  });

  it('asks a sum with four answers', () => {
    menu.open();
    choose('Schwer');
    expect(heard).toEqual([{ type: 'start' }]);
    expect(outline(root())).toMatchSnapshot();
    expect(rightOne()).toBeGreaterThanOrEqual(0);
  });

  it('praises a right answer and goes on after 0.9 seconds', () => {
    menu.open();
    choose('Leicht');
    const chosen = answers()[rightOne()];
    chosen.click();
    expect(chosen.className).toBe('answer-btn right');
    expect([feedback().className, feedback().textContent]).toEqual(['school-feedback', 'Richtig! Super gerechnet! ⭐']);
    expect(answers().filter((b) => !b.disabled)).toEqual([]);
    expect(given()).toEqual([{ type: 'answer', right: true }]);
    vi.advanceTimersByTime(899);
    expect(progress()).toBe('Aufgabe 1 von 5');
    vi.advanceTimersByTime(1);
    expect(progress()).toBe('Aufgabe 2 von 5');
    expect(answers().filter((b) => b.disabled)).toEqual([]);
  });

  it('tells the right answer after a wrong one and leaves more time to read it', () => {
    menu.open();
    choose('Leicht');
    const result = answers()[rightOne()].textContent;
    const chosen = answers()[(rightOne() + 1) % 4];
    chosen.click();
    expect(chosen.className).toBe('answer-btn wrong');
    expect([feedback().className, feedback().textContent]).toEqual(['school-feedback bad', `Fast! Richtig ist ${result}. Beim nächsten Mal klappt’s! 💪`]);
    expect(given()).toEqual([{ type: 'answer', right: false }]);
    vi.advanceTimersByTime(1699);
    expect(progress()).toBe('Aufgabe 1 von 5');
    vi.advanceTimersByTime(1);
    expect(progress()).toBe('Aufgabe 2 von 5');
  });

  it('ends with a report card, a grade and coins', () => {
    menu.open();
    choose('Schwer');
    for (const right of [true, true, false, true]) answer(right);
    expect(progress()).toBe('Aufgabe 5 von 5');
    answer(true);
    expect(heard.at(-1)).toEqual({ type: 'done', grade: 2, coins: 21 });
    expect(outline(root())).toMatchSnapshot();
  });

  it('has no coins for nothing, and counts from the start in the next lesson', () => {
    menu.open();
    choose('Leicht');
    for (let i = 0; i < 5; i++) answer(false);
    expect(heard.at(-1)).toEqual({ type: 'done', grade: 6, coins: 0 });
    expect(texts(page, '.report-coins')).toEqual(['Diesmal gibt es noch keine Münzen. Üben macht schlau!']);
    button(page, 'Nochmal rechnen').click();
    expect(texts(page, '.school-intro')).toEqual(['Guten Morgen! Was möchtest du heute üben?']);
    choose('Mittel');
    for (let i = 0; i < 5; i++) answer(true);
    expect(heard.at(-1)).toEqual({ type: 'done', grade: 1, coins: 20 });
    button(page, 'Nochmal rechnen').click();
    choose('Leicht');
    for (let i = 0; i < 5; i++) answer(i === 0);
    expect(heard.at(-1)).toEqual({ type: 'done', grade: 5, coins: 1 });
  });

  it('sends her home from the report card', () => {
    menu.open();
    choose('Leicht');
    for (let i = 0; i < 5; i++) answer(true);
    button(page, 'Nach Hause gehen').click();
    expect(heard.at(-1)).toEqual({ type: 'home' });
    expect(open(menu)).toEqual([false, false]);
  });

  it.each(['Digit', 'Numpad'])('takes the keys 1 to 4 (%s) for the answers from left to right', (keys) => {
    menu.open();
    choose('Leicht');
    for (let n = 1; n <= 4; n++) {
      menu.key(`${keys}${n}`);
      expect(answers().map((b) => b.classList.length > 1)).toEqual([1, 2, 3, 4].map((i) => i === n));
      // Only the first answer counts.
      menu.key(`${keys}${(n % 4) + 1}`);
      expect(given()).toHaveLength(n);
      vi.advanceTimersByTime(1700);
    }
  });

  it('has nothing to answer with other keys or while she chooses', () => {
    menu.open();
    menu.key('Digit1');
    choose('Leicht');
    menu.key('Digit5');
    menu.key('KeyA');
    expect(heard).toEqual([{ type: 'start' }]);
  });

  it('forgets the lesson when it is closed in the middle of an answer', () => {
    menu.open();
    choose('Leicht');
    answers()[0].click();
    button(page, 'Schließen (Esc)').click();
    expect(open(menu)).toEqual([false, false]);
    menu.open();
    vi.advanceTimersByTime(5000);
    expect(texts(page, '.school-intro')).toHaveLength(1);
    menu.key('Digit2');
    expect(given()).toHaveLength(1);
  });
});
