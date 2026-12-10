// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CAT_PRICE, Game, MAX_CATS } from '../../src/core/game';
import { SKINS } from '../../src/core/look';
import { CatsMenu } from '../../src/ui/catsMenu';
import { CookMenu } from '../../src/ui/cookMenu';
import { FigureMenu } from '../../src/ui/figureMenu';
import { SchoolMenu } from '../../src/ui/schoolMenu';
import { ShopMenu } from '../../src/ui/shop';
import { TEXT } from '../../src/ui/text';

let panel: HTMLElement;

beforeEach(() => {
  panel = document.createElement('main');
  document.body.append(panel);
});

afterEach(() => {
  panel.remove();
  vi.useRealTimers();
});

function click(selector: string): void {
  panel.querySelector<HTMLElement>(selector)!.click();
}

it('keeps name and size editing keys inside the cat editor except Escape', () => {
  const menu = new CatsMenu(panel, new Game(), vi.fn());
  const keys = vi.fn();
  panel.addEventListener('keydown', keys);
  menu.toggle();
  const name = panel.querySelector<HTMLInputElement>('.cat-name')!;
  const slider = panel.querySelector<HTMLInputElement>('.size-slider')!;
  name.focus();
  name.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));
  expect(document.activeElement).toBe(name);
  name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(document.activeElement).not.toBe(name);
  slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  expect(keys).not.toHaveBeenCalled();
  for (const control of [name, slider]) control.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(keys).toHaveBeenCalledTimes(2);
  menu.toggle();
  expect(menu.isOpen).toBe(false);
  menu.open();
  click('.cats-menu');
  expect(menu.isOpen).toBe(false);
});

it('changes the selected skin and toggles freckles', () => {
  const { wardrobe } = new Game();
  const change = vi.fn();
  const menu = new FigureMenu(panel, wardrobe, change);
  menu.toggle();
  click(`[aria-label="${SKINS[3].name}"]`);
  expect(wardrobe.look.skin).toBe(SKINS[3].color);
  const freckles = () => [...panel.querySelectorAll('button')].find((button) => button.textContent.includes('Sommersprossen'))!;
  freckles().click();
  expect(wardrobe.look.freckles).toBe(true);
  expect(freckles().textContent).toBe(TEXT.figure.frecklesOn);
  freckles().click();
  expect(wardrobe.look.freckles).toBe(false);
  expect(change).toHaveBeenCalledTimes(3);
  menu.toggle();
  expect(menu.isOpen).toBe(false);
  menu.open();
  click('.shop-close');
  expect(menu.isOpen).toBe(false);
});

it('keeps stove actions disabled while a dish is waiting to be eaten', () => {
  const game = new Game();
  game.wardrobe.gear.push('pan', 'cutlery');
  game.wardrobe.pantry.egg = 3;
  expect(game.cookMeal('spiegelei')).toBe('ok');
  const menu = new CookMenu(panel, game, vi.fn());
  menu.open();
  expect(panel.querySelector('.shop-hint')?.textContent).toBe(TEXT.cook.busy);
  expect([...panel.querySelectorAll<HTMLButtonElement>('.shop-buy')].every((button) => button.disabled)).toBe(true);
  click('.shop-close');
  expect(menu.isOpen).toBe(false);
});

it('gives feedback for wrong answers and lets the player try another lesson', () => {
  vi.useFakeTimers();
  const onEvent = vi.fn();
  const menu = new SchoolMenu(panel, onEvent);
  menu.open();
  menu.key('Escape');
  expect(onEvent).not.toHaveBeenCalled();
  click('.level-btn');
  expect(onEvent).toHaveBeenCalledExactlyOnceWith({ type: 'start' });
  for (let question = 0; question < 5; question++) {
    const [, a, b] = /^(\d+) \+ (\d+) = \?$/.exec(panel.querySelector('.school-sum')!.textContent)!;
    const answer = Number(a) + Number(b);
    const buttons = [...panel.querySelectorAll<HTMLButtonElement>('.answer-btn')];
    const index = buttons.findIndex((button) => Number(button.textContent) !== answer);
    menu.key(`Numpad${index + 1}`);
    expect(buttons[index].classList.contains('wrong')).toBe(true);
    expect(panel.querySelector('.school-feedback')?.textContent).toBe(TEXT.school.wrong(answer));
    menu.key(`Numpad${index + 1}`);
    expect(onEvent).toHaveBeenCalledTimes(question + 2);
    vi.advanceTimersByTime(1700);
  }
  expect(onEvent).toHaveBeenLastCalledWith({ type: 'done', grade: 6, coins: 0 });
  expect(panel.querySelector('.report-coins')?.textContent).toBe(TEXT.school.noCoins);
  click('.report-actions button:first-child');
  expect(panel.querySelectorAll('.level-btn')).toHaveLength(5);
  click('.shop-close');
  expect(menu.isOpen).toBe(false);
});

it('does not charge for rejected adoptions or show unowned gear in the wardrobe', () => {
  const game = new Game();
  const change = vi.fn();
  const menu = new ShopMenu(panel, game, change);
  menu.toggle();
  menu.toggle();
  expect(menu.isOpen).toBe(false);
  menu.open('wardrobe');
  expect(panel.textContent).not.toContain(TEXT.gearNames.backpack);
  menu.open('shop', 'cats');
  const adoption = () =>
    [...panel.querySelectorAll<HTMLButtonElement>('.shop-item button')].find(
      (button) => button.closest('.shop-item')?.querySelector('.shop-name')?.textContent === TEXT.shop.newCat,
    )!;
  const initialCats = game.cats.length;
  adoption().click();
  expect(change).toHaveBeenLastCalledWith('poor');
  expect(game.cats).toHaveLength(initialCats);
  game.wardrobe.money = CAT_PRICE * (MAX_CATS - initialCats + 1);
  while (game.cats.length < MAX_CATS) expect(game.buyCat()).not.toBeNull();
  const money = game.money;
  adoption().click();
  expect(change).toHaveBeenLastCalledWith('full');
  expect(game.money).toBe(money);
  vi.useFakeTimers();
  menu.open('shop', 'cats');
  adoption().click();
  vi.advanceTimersByTime(2200);
  expect(panel.querySelector('.shop-toast')?.classList.contains('show')).toBe(false);
  click('.shop.open');
  expect(menu.isOpen).toBe(false);
});
