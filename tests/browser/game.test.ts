// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { SoundName } from '../../src/audio';
import type { GameEvent } from '../../src/core/game';
import { BUILDINGS, groundY, SHELVES, SPOTS } from '../../src/core/world';
import { TEXT } from '../../src/ui/text';
import { eventually, START } from './patience';

beforeAll(async () => {
  localStorage.clear();
  document.body.insertAdjacentHTML('beforeend', '<canvas id="stage"></canvas><div id="ui"></div>');
  await import('../../src/main');
  const { engine } = window.__katzen.app;
  // Without a graphics card a full picture takes seconds. The tests would run far ahead of the drawing and
  // then have to wait for all of it, so the pictures are small.
  engine.setHardwareScalingLevel(8);
  await page.getByRole('button', { name: 'Los geht’s!' }).click();
  await eventually(() => {
    expect(document.querySelector('.title-screen')).toBeNull();
  });
  engine.stopRenderLoop();
}, START);

afterAll(() => {
  window.dispatchEvent(new Event('pagehide'));
  window.__katzen.app.engine.dispose();
  localStorage.clear();
});

function press(code: string): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
  window.__katzen.app.frame(1 / 60);
  window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
}

it('changes the figure and keeps the selected look in the saved game', async () => {
  const { game } = window.__katzen.app;
  press('KeyF');
  await expect.element(page.getByRole('heading', { name: /Meine Figur/ })).toBeVisible();
  await page.getByRole('button', { name: 'Dutt', exact: true }).click();
  expect(game.wardrobe.look.hairStyle).toBe('dutt');
  press('Escape');
  press('KeyS');
  await expect.element(page.getByText('Gespeichert!', { exact: false })).toBeVisible();
  expect(localStorage.getItem('helgas-katzenspiel/save')).toContain('"hairStyle":"dutt"');
});

it('cooks a dish when the ingredients and equipment are available', async () => {
  const { game } = window.__katzen.app;
  const stove = SPOTS.find(({ id }) => id === 'stove')!;
  game.goHome();
  Object.assign(game.girl, { x: stove.x, y: groundY(stove.x), z: stove.z, onGround: true });
  const button = page.getByRole('button', { name: 'Kochen' }).first();
  press('Enter');
  await expect.element(button).toBeDisabled();
  press('Escape');
  game.wardrobe.pantry.egg = 1;
  game.wardrobe.gear.push('pan', 'cutlery');
  press('Enter');
  await expect.element(button).toBeEnabled();
  await button.click();
  expect(game.meal).not.toBeNull();
  expect(game.wardrobe.pantry.egg).toBe(0);
  const table = SPOTS.find(({ id }) => id === 'table')!;
  Object.assign(game.girl, { x: table.x, z: table.z, onGround: true });
  window.__katzen.app.frame(0);
  expect(document.querySelector('.prompt')?.textContent).toContain('essen');
});

it('opens a lesson from the school door and closes it with Escape', async () => {
  const { game } = window.__katzen.app;
  const school = BUILDINGS.find(({ id }) => id === 'school')!;
  Object.assign(game.girl, { place: 'garden', x: school.x, y: groundY(school.x), z: school.front - 0.5, onGround: true });
  press('Enter');
  await page.getByRole('button', { name: /Leicht/ }).click();
  await expect.element(page.getByText('Aufgabe 1 von 5')).toBeVisible();
  press('Digit1');
  expect(document.querySelector('.school-feedback')?.textContent).toMatch(/Richtig|Antwort/);
  press('Escape');
  expect(window.__katzen.app.school.isOpen).toBe(false);
});

it('buys a cat and edits its colour and name through the two menus', async () => {
  const { game } = window.__katzen.app;
  const previousCats = game.cats.length;
  game.wardrobe.money = 100;
  press('KeyK');
  await page.getByRole('button', { name: /Für Katzen/ }).click();
  const buyCat = [...document.querySelectorAll<HTMLButtonElement>('.shop.open .shop-item button')].find((button) =>
    button.closest('.shop-item')?.textContent.includes('Neue Katze'),
  )!;
  expect(buyCat.disabled).toBe(false);
  buyCat.click();
  expect(game.cats).toHaveLength(previousCats + 1);
  expect(game.money).toBe(0);
  press('Escape');

  press('KeyM');
  const name = page.getByRole('textbox').first();
  await name.fill('  Wolke  ');
  name.element().dispatchEvent(new Event('change'));
  expect(game.cats[0].name).toBe('Wolke');
  await page.getByRole('button', { name: 'Gold' }).first().click();
  expect(game.cats[0].coat).toBe('gold');
  const size = page.getByRole('slider').first();
  await size.fill('1.5');
  expect(game.cats[0].size).toBe(1.5);
  press('Escape');
});

it('draws saved toys and bowls, updates their appearance, and removes used props', () => {
  const { game, world } = window.__katzen.app;
  const { scene } = world;
  const { x, z, place } = game.girl;
  const yarn = game.pushToy({ kind: 'yarn', x: x + 1, z, place });
  const ball = game.pushToy({ kind: 'ball', x: x + 2, z, place });
  const mouse = game.pushToy({ kind: 'mouse', x: x + 3, z, place });
  const food = game.pushBowl({ kind: 'food', x: x + 4, z, place, portions: 3 });
  const milk = game.pushBowl({ kind: 'milk', x: x + 5, z, place, portions: 2 });
  yarn.spin = 0.6;
  mouse.vx = -1;
  world.update(0.1, false);

  const yarnNode = scene.getTransformNodeByName(`toy${yarn.id}`)!;
  const ballNode = scene.getTransformNodeByName(`toy${ball.id}`)!;
  const mouseNode = scene.getTransformNodeByName(`toy${mouse.id}`)!;
  const foodNode = scene.getTransformNodeByName(`bowl${food.id}`)!;
  const milkNode = scene.getTransformNodeByName(`bowl${milk.id}`)!;
  const fill = foodNode.getChildMeshes().find((mesh) => mesh.name === 'groundFill')!;
  expect(yarnNode.getChildMeshes().filter((mesh) => mesh.name === 'strand')).toHaveLength(3);
  expect(yarnNode.rotation.z).toBeCloseTo(-0.6);
  expect(ballNode.getChildMeshes().some((mesh) => mesh.name === 'bell')).toBe(true);
  expect(mouseNode.rotation.y).toBe(Math.PI);
  expect(milkNode.getChildMeshes().find((mesh) => mesh.name === 'groundFill')?.material?.name).toBe('groundMilk');
  expect(fill.position.y).toBeCloseTo(0.24);

  mouse.vx = 1;
  food.portions = 1;
  world.update(0.3, false);
  expect(mouseNode.rotation.y).toBe(0);
  expect(fill.position.y).toBeCloseTo(0.16);
  game.toys.length = 0;
  game.bowls.splice(game.bowls.indexOf(food), 2);
  world.update(0.1, false);
  expect([yarnNode, ballNode, mouseNode, foodNode, milkNode].every((node) => node.isDisposed())).toBe(true);
});

it('handles feeding, spell effects and a coin pickup through normal game inputs', () => {
  const app = window.__katzen.app;
  const { game, world } = app;
  const { scene } = world;
  const sound = vi.spyOn(app.sound, 'play');
  const cat = game.cats[0];
  const { girl, wardrobe } = game;
  const x = 225;
  Object.assign(girl, { place: 'garden', x, y: groundY(x), z: 0, onGround: true });
  Object.assign(cat, { place: 'garden', x: x + 1, z: 0, mood: 'sit', timer: 20 });
  try {
    wardrobe.supplies.treat = 1;
    press('Digit2');
    expect(wardrobe.supplies.treat).toBe(0);
    expect(scene.getTransformNodeByName('bowlNode')).not.toBeNull();
    expect(sound).toHaveBeenCalledWith('eat');

    press('KeyY');
    expect(sound).toHaveBeenCalledWith('magic');
    expect(scene.meshes.filter((mesh) => mesh.name === 'p').length).toBeGreaterThanOrEqual(26);

    const coin = game.pushCoin({ x: x + 5, y: groundY(x + 5) + 0.5, z: girl.z, place: 'garden' });
    app.frame(0.01);
    const coinModel = scene.getMeshByName(`coin${coin.id}`)!;
    expect(coinModel).not.toBeNull();
    const money = wardrobe.money;
    girl.x = coin.x;
    app.frame(0.01);
    expect(wardrobe.money).toBe(money + 1);
    expect(sound).toHaveBeenCalledWith('coin');

    world.update(0.3, false);
    expect(coinModel.isDisposed()).toBe(false);
    world.update(0.3, false);
    expect(coinModel.isDisposed()).toBe(true);
    world.update(3, false);
    expect(scene.getTransformNodeByName('bowlNode')).toBeNull();
  } finally {
    sound.mockRestore();
  }
});

it('explains unavailable supplies and actions in the HUD', () => {
  const { game, sound } = window.__katzen.app;
  const audio = vi.spyOn(sound, 'play');
  Object.assign(game.girl, { place: 'garden', x: 225, z: 0, onGround: true });
  game.wardrobe.supplies.food = 0;
  game.wardrobe.supplies.milk = 0;
  game.wardrobe.toys.length = 0;
  game.setBackpack(false);
  try {
    for (const [key, text] of [
      ['Digit1', TEXT.noSupply('food')],
      ['Numpad4', TEXT.noSupply('milk')],
      ['Digit3', TEXT.noToy('none')],
      ['KeyR', TEXT.noBackpack],
    ]) {
      audio.mockClear();
      press(key);
      expect(document.querySelector('.toast')?.textContent).toBe(text);
      expect(audio).toHaveBeenCalledWith('nope');
    }
  } finally {
    audio.mockRestore();
  }
});

it('connects completed game actions to the corresponding on-screen and audio feedback', () => {
  const app = window.__katzen.app;
  const { game, sound } = app;
  const [cat, other] = game.cats;
  const cases: { event: GameEvent; text: string; effect: SoundName }[] = [
    { event: { type: 'squabble', cat: cat.id, with: other.id }, text: TEXT.squabble(cat.name, other.name), effect: 'hiss' },
    { event: { type: 'search', spot: 'cupboard', found: 0 }, text: TEXT.searched('cupboard', 0), effect: 'empty' },
    { event: { type: 'search', spot: 'cupboard', found: 1 }, text: TEXT.searched('cupboard', 1), effect: 'found' },
    { event: { type: 'search', spot: 'cupboard', found: 3 }, text: TEXT.searched('cupboard', 3), effect: 'found' },
    { event: { type: 'bowls', milk: true, food: true, noFood: false }, text: TEXT.bowls(true, true, false), effect: 'pour' },
    { event: { type: 'bowls', milk: true, food: false, noFood: true }, text: TEXT.bowls(true, false, true), effect: 'pour' },
    { event: { type: 'bowls', milk: false, food: false, noFood: true }, text: TEXT.bowls(false, false, true), effect: 'nope' },
    { event: { type: 'bowls', milk: false, food: false, noFood: false }, text: TEXT.bowls(false, false, false), effect: 'nope' },
    { event: { type: 'backpackFull' }, text: TEXT.backpackFull, effect: 'nope' },
    { event: { type: 'backpackIn', cat: cat.id }, text: TEXT.backpackIn(cat.name), effect: 'putDown' },
    { event: { type: 'seekStart', cats: 2 }, text: TEXT.seekStart, effect: 'click' },
    { event: { type: 'seekGo' }, text: TEXT.seekGo, effect: 'shopBell' },
    { event: { type: 'found', cat: cat.id, left: 1 }, text: TEXT.seekFound(cat.name, 1), effect: 'found' },
    { event: { type: 'found', cat: other.id, left: 0 }, text: TEXT.seekFound(other.name, 0), effect: 'found' },
    { event: { type: 'seekDone', coins: 4 }, text: TEXT.seekDone(4), effect: 'kitten' },
    { event: { type: 'seekStop' }, text: TEXT.seekStop, effect: 'click' },
    { event: { type: 'seekNoCats' }, text: TEXT.seekNoCats, effect: 'nope' },
    { event: { type: 'meal', recipe: 'kakao', ok: true }, text: TEXT.meal('kakao', true), effect: 'eat' },
    { event: { type: 'meal', recipe: 'kakao', ok: false }, text: TEXT.meal('kakao', false), effect: 'nope' },
    { event: { type: 'kitten', cat: cat.id }, text: TEXT.kitten(cat.name), effect: 'kitten' },
    { event: { type: 'coinFaster', perCoin: 2 }, text: TEXT.coinFaster(2), effect: 'found' },
    { event: { type: 'coinFaster', perCoin: 1 }, text: TEXT.coinFaster(1), effect: 'found' },
  ];
  const drain = vi.spyOn(game, 'drainEvents');
  const audio = vi.spyOn(sound, 'play');
  try {
    for (const { event, text, effect } of cases) {
      drain.mockReturnValueOnce([event]);
      audio.mockClear();
      app.frame(0);
      expect(document.querySelector('.toast')?.textContent, event.type).toBe(text);
      expect(audio, event.type).toHaveBeenCalledWith(effect);
    }
  } finally {
    audio.mockRestore();
    drain.mockRestore();
  }
});

it.each([
  ['Leicht', '+', 10],
  ['Plus bis 120', '+', 30],
  ['Kleines Einmaleins', '×', 30],
] as const)('awards coins for a complete %s lesson and lets the player go home', (name, operation, reward) => {
  const { game, school, sound } = window.__katzen.app;
  const playSound = vi.spyOn(sound, 'play');
  const money = game.money;
  vi.useFakeTimers();
  try {
    school.open();
    const levels = [...document.querySelectorAll<HTMLButtonElement>('.school .level-btn')];
    levels.find((button) => button.querySelector('.level-name')?.textContent === name)!.click();
    expect(playSound).toHaveBeenCalledWith('click');
    for (let question = 0; question < 5; question++) {
      const sum = document.querySelector('.school-sum')!.textContent;
      const [, left, operator, right] = /^(\d+) ([+×]) (\d+) = \?$/.exec(sum)!;
      expect(operator).toBe(operation);
      const answer = operation === '+' ? Number(left) + Number(right) : Number(left) * Number(right);
      const choices = [...document.querySelectorAll<HTMLButtonElement>('.answer-btn')];
      const choice = choices.findIndex((button) => Number(button.textContent) === answer);
      expect(choice).toBeGreaterThanOrEqual(0);
      school.key(`Digit${choice + 1}`);
      expect(choices[choice].classList.contains('right')).toBe(true);
      expect(choices.every((button) => button.disabled)).toBe(true);
      vi.advanceTimersByTime(900);
    }
    expect(document.querySelector('.report-grade')?.textContent).toBe('1');
    expect(game.money).toBe(money + reward);
    document.querySelector<HTMLButtonElement>('.report-actions button:last-child')!.click();
    expect(school.isOpen).toBe(false);
    expect(game.girl.place).toBe('house');
  } finally {
    playSound.mockRestore();
    school.close();
    vi.useRealTimers();
  }
});

it('handles purchases and opens the wardrobe with only owned outfits', async () => {
  const { game, shop } = window.__katzen.app;
  const wardrobe = game.wardrobe;
  const button = (name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('.shop.open .shop-item button')].find(
      (item) => item.closest('.shop-item')?.querySelector('.shop-name')?.textContent === name,
    )!;
  wardrobe.money = 0;
  shop.open('shop', 'clothes');
  press('KeyM');
  expect(window.__katzen.app.catsMenu.isOpen).toBe(false);
  expect(shop.isOpen).toBe(true);
  button('Lila Pulli').click();
  expect(wardrobe.owned).not.toContain('top-lila');
  expect(document.querySelector('.shop-toast')?.textContent).toBe(TEXT.shop.tooPoor);

  wardrobe.money = 50;
  button('Lila Pulli').click();
  expect(wardrobe.outfit.top).toBe('top-lila');
  button('Rucksack').click();
  expect(wardrobe.wearBackpack).toBe(true);
  button('Rucksack').click();
  expect(wardrobe.wearBackpack).toBe(false);
  await page.getByRole('button', { name: TEXT.shop.tabKitchen }).click();
  const eggs = wardrobe.pantry.egg;
  button('Ei').click();
  expect(wardrobe.pantry.egg).toBe(eggs + 1);
  await page.getByRole('button', { name: TEXT.shop.tabDeco }).click();
  button('Kuschelkissen').click();
  expect(wardrobe.deco).toContain('deco-kissen');

  shop.open('wardrobe');
  expect(button('Lila Pulli').disabled).toBe(true);
  expect(button('Weiße Bluse')).toBeUndefined();
  button('Rosa Shirt').click();
  expect(wardrobe.outfit.top).toBe('top-rosa');
  shop.close();
});

it('keeps the carried cat with the player while flying and returns it from the backpack', () => {
  const app = window.__katzen.app;
  const { game } = app;
  const [cat] = game.cats;
  const { girl } = game;
  const x = 225;
  Object.assign(girl, { place: 'garden', x, y: groundY(x), z: 0, onGround: true });
  Object.assign(cat, { place: 'garden', x: x + 1, z: 0, mood: 'sit', timer: 20 });
  if (!game.wardrobe.gear.includes('backpack')) game.wardrobe.gear.push('backpack');
  game.setBackpack(true);
  const audio = vi.spyOn(app.sound, 'play');
  try {
    press('KeyN');
    expect(girl.carrying).toBe(cat.id);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true }));
    app.frame(1 / 60);
    app.frame(1 / 60);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', bubbles: true }));
    expect(girl.onGround).toBe(false);
    expect(cat.y).toBe(girl.y);
    expect(audio.mock.calls.filter(([name]) => name === 'twinkle')).toHaveLength(1);
    press('KeyR');
    expect(girl.backpack).toContain(cat.id);
    expect(cat.mood).toBe('backpack');
    press('KeyR');
    expect(girl.carrying).toBe(cat.id);
    press('KeyN');
    expect(girl.carrying).toBeNull();
    expect(cat.mood).not.toBe('carried');
    for (let step = 0; step < 12 && !girl.onGround; step++) app.frame(0.1);
    expect(girl.onGround).toBe(true);
    expect(audio).toHaveBeenCalledWith('land');
  } finally {
    audio.mockRestore();
  }
});

it('toggles help and sound, and reports when the browser refuses to save', () => {
  const { sound } = window.__katzen.app;
  const help = document.querySelector('.panel.help')!;
  press('KeyH');
  expect(help.classList.contains('hidden')).toBe(true);
  press('KeyH');
  expect(help.classList.contains('hidden')).toBe(false);
  press('KeyT');
  expect(sound.muted).toBe(true);
  expect(document.querySelector('.toast')?.textContent).toBe(TEXT.muted(true));
  press('KeyT');
  expect(sound.muted).toBe(false);

  const save = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage denied', 'SecurityError');
  });
  try {
    press('KeyS');
    expect(document.querySelector('.toast')?.textContent).toBe(TEXT.saveFailed);
  } finally {
    save.mockRestore();
  }
});

it('puts down a bowl, throws and picks up a toy, and plays the feather sound', () => {
  const app = window.__katzen.app;
  const { game } = app;
  const x = 225;
  Object.assign(game.girl, { place: 'garden', x, y: groundY(x), z: 0, onGround: true });
  for (const cat of game.cats) Object.assign(cat, { place: 'garden', x: x + 12, z: 0, mood: 'sit', timer: 20 });
  game.wardrobe.supplies.milk = 1;
  game.wardrobe.toys.push('yarn', 'feather');
  const audio = vi.spyOn(app.sound, 'play');
  try {
    press('Digit4');
    expect(game.bowls.some((bowl) => !bowl.fixed && bowl.kind === 'milk')).toBe(true);
    expect(audio).toHaveBeenCalledWith('pour');
    press('Digit3');
    const toy = game.toys.find((item) => item.kind === 'yarn')!;
    expect(toy).toBeDefined();
    expect(audio).toHaveBeenCalledWith('throw');
    app.frame(0.55);
    Object.assign(game.girl, { x: toy.x, z: toy.z, onGround: true });
    press('NumpadEnter');
    expect(game.toys).not.toContain(toy);
    expect(audio).toHaveBeenCalledWith('pickUp');
    press('Digit5');
    expect(audio).toHaveBeenCalledWith('twinkle');
    expect(audio).toHaveBeenCalledWith('meow');
  } finally {
    audio.mockRestore();
  }
});

it('describes kittens and grown cats and refreshes the scene after a cat leaves', async () => {
  const app = window.__katzen.app;
  const { game, world } = app;
  const [kitten, adult] = game.cats;
  kitten.growth = 0.6;
  adult.growth = 1.2;
  press('KeyM');
  await expect.element(page.getByText(TEXT.catsMenu.kitten(20), { exact: false })).toBeVisible();
  await expect.element(page.getByText(TEXT.catsMenu.grown(20), { exact: false })).toBeVisible();
  document.querySelector<HTMLButtonElement>('.cats-menu .shop-close')!.click();
  expect(app.catsMenu.isOpen).toBe(false);

  const count = world.scene.transformNodes.filter((node) => node.name === 'cat').length;
  const last = game.cats.at(-1)!;
  expect([...document.querySelectorAll('.cat-tag')].some((tag) => tag.textContent === last.name)).toBe(true);
  const removed = game.cats.pop()!;
  world.syncCats();
  app.frame(0);
  expect(world.scene.transformNodes.filter((node) => node.name === 'cat')).toHaveLength(count - 1);
  expect([...document.querySelectorAll('.cat-tag')].some((tag) => tag.textContent === removed.name)).toBe(false);
});

it('opens the appropriate panel when using a shop shelf or the wardrobe', () => {
  const app = window.__katzen.app;
  const { game } = app;
  const shelf = SHELVES.find(({ id }) => id === 'kitchen')!;
  Object.assign(game.girl, { place: 'shop', x: shelf.x, z: shelf.z, onGround: true });
  press('Enter');
  expect(document.querySelector('.shop.open .shop-tab.active')?.textContent).toBe(TEXT.shop.tabKitchen);
  document.querySelector<HTMLButtonElement>('.shop.open .shop-close')!.click();
  expect(app.shop.isOpen).toBe(false);

  const wardrobe = SPOTS.find(({ id }) => id === 'wardrobe')!;
  Object.assign(game.girl, { place: 'house', x: wardrobe.x, z: wardrobe.z, onGround: true });
  press('Enter');
  expect(document.querySelector('.shop.open h2')?.textContent).toBe(TEXT.shop.wardrobeTitle);
  press('Escape');
});

it('stops moving when the window loses focus and autosaves when it is hidden', () => {
  const app = window.__katzen.app;
  const { game, engine } = app;
  const resize = vi.spyOn(engine, 'resize');
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  const start = 225;
  Object.assign(game.girl, { place: 'garden', x: start, z: 0, onGround: true });
  try {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }));
    app.frame(0.1);
    expect(game.girl.x).toBeGreaterThan(start);
    const firstX = game.girl.x;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', repeat: true, bubbles: true }));
    app.frame(0.1);
    expect(game.girl.x).toBeGreaterThan(firstX);
    const x = game.girl.x;
    window.dispatchEvent(new Event('blur'));
    app.frame(0.1);
    expect(game.girl.x).toBeCloseTo(x);
    window.dispatchEvent(new Event('resize'));
    expect(resize).toHaveBeenCalled();

    game.cats[0].name = 'Morgenstern';
    document.dispatchEvent(new Event('visibilitychange'));
    expect(localStorage.getItem('helgas-katzenspiel/save')).not.toContain('Morgenstern');
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(localStorage.getItem('helgas-katzenspiel/save')).toContain('Morgenstern');
  } finally {
    resize.mockRestore();
    visibility.mockRestore();
  }
});

it('explains why cooking failed if the kitchen changes before a recipe is clicked', () => {
  const { cook, game } = window.__katzen.app;
  const { wardrobe } = game;
  game.meal = null;
  if (!wardrobe.gear.includes('pan')) wardrobe.gear.push('pan');
  if (!wardrobe.gear.includes('cutlery')) wardrobe.gear.push('cutlery');
  wardrobe.pantry.egg = 1;
  cook.open();
  const recipe = () => document.querySelector<HTMLButtonElement>('.cook .shop-buy')!;
  expect(recipe().disabled).toBe(false);
  game.meal = 'kakao';
  recipe().click();
  expect(document.querySelector('.toast')?.textContent).toBe(TEXT.cook.busy);
  expect(wardrobe.pantry.egg).toBe(1);
  game.meal = null;
  cook.open();
  expect(recipe().disabled).toBe(false);
  wardrobe.pantry.egg = 0;
  recipe().click();
  expect(document.querySelector('.toast')?.textContent).toBe(TEXT.cook.missing);
  expect(game.meal).toBeNull();
});

it('keeps arithmetic keys in class and plays the empty reward for five incorrect answers', () => {
  const app = window.__katzen.app;
  const money = app.game.money;
  const audio = vi.spyOn(app.sound, 'play');
  vi.useFakeTimers();
  try {
    app.school.open();
    press('KeyK');
    expect(app.shop.isOpen).toBe(false);
    document.querySelector<HTMLButtonElement>('.school .level-btn')!.click();
    for (let question = 0; question < 5; question++) {
      const sum = document.querySelector('.school-sum')!.textContent;
      const [, left, right] = /^(\d+) \+ (\d+) = \?$/.exec(sum)!;
      const answer = Number(left) + Number(right);
      const choices = [...document.querySelectorAll<HTMLButtonElement>('.answer-btn')];
      const wrong = choices.findIndex((button) => Number(button.textContent) !== answer);
      press(`Digit${wrong + 1}`);
      expect(choices[wrong].classList.contains('wrong')).toBe(true);
      vi.advanceTimersByTime(1700);
    }
    expect(audio).toHaveBeenCalledWith('empty');
    expect(app.game.money).toBe(money);
    press('Escape');
    expect(app.school.isOpen).toBe(false);
  } finally {
    audio.mockRestore();
    app.school.close();
    vi.useRealTimers();
  }
});

it('limits simultaneous cat sounds and tolerates stale events after views are removed', () => {
  const app = window.__katzen.app;
  const { game, sound, world } = app;
  const audio = vi.spyOn(sound, 'play');
  const events = vi.spyOn(game, 'drainEvents');
  const missingCat = 9999;
  try {
    events.mockReturnValueOnce([
      { type: 'hearts', cat: missingCat, count: 1 },
      { type: 'hearts', cat: game.cats[0].id, count: 2 },
      { type: 'hearts', cat: missingCat, count: 2 },
      { type: 'feed', cat: missingCat, supply: 'food', fromBowl: true },
      { type: 'squabble', cat: missingCat, with: missingCat },
      { type: 'coinSpawn', coin: -1 },
      { type: 'coin', coin: -1 },
    ]);
    app.frame(0);
    const catVoices = audio.mock.calls.filter(([name]) => name === 'meow' || name === 'purr');
    expect(catVoices).toHaveLength(2);
    expect(audio).toHaveBeenCalledWith('heart');
    expect(world.catTop(missingCat)).toBeNull();
    expect(world.scene.getTransformNodeByName('coin-1')).toBeNull();
  } finally {
    audio.mockRestore();
    events.mockRestore();
  }
});

it('shows hide-and-seek progress after the countdown and clears it when the player stops', () => {
  const app = window.__katzen.app;
  const { game } = app;
  const x = 225;
  Object.assign(game.girl, { place: 'garden', x, y: groundY(x), z: 0, onGround: true });
  for (const cat of game.cats) Object.assign(cat, { place: 'garden', mood: 'sit', timer: 20 });
  const badge = document.querySelector<HTMLElement>('.seek-badge')!;
  press('KeyV');
  expect(game.seek?.phase).toBe('count');
  expect(badge.style.display).toBe('none');
  app.frame(3.2);
  expect(game.seek?.phase).toBe('seek');
  expect(badge.style.display).toBe('');
  expect(badge.textContent).toBe(TEXT.seeking(0, game.cats.length));
  press('KeyV');
  expect(game.seek).toBeNull();
  expect(badge.style.display).toBe('none');
});
