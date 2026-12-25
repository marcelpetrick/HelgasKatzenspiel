// @vitest-environment happy-dom
// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** The whole game with real rules, menus and saving, but without a graphics card: engine and scene are stand-ins. */
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { button, find, outline, press, texts } from './support/page';
import { Locks } from './support/locks';
import { App } from '../src/app';
import type { Game, GameEvent, Input } from '../src/core/game';

const stage = vi.hoisted(() => ({
  engine: { args: [] as unknown[], loop: null as (() => void) | null, delta: 16, resized: 0 },
  /** What the scene was asked to do, in order. */
  calls: [] as string[],
}));

vi.mock('@babylonjs/core/Engines/engine', () => ({
  Engine: class {
    constructor(...args: unknown[]) {
      stage.engine.args = args;
    }
    getDeltaTime = () => stage.engine.delta;
    resize = () => stage.engine.resized++;
    runRenderLoop(loop: () => void) {
      stage.engine.loop = loop;
    }
    stopRenderLoop() {
      stage.engine.loop = null;
    }
  },
}));
vi.mock('../src/render/world', () => ({
  World: class {
    constructor(_engine: unknown, game: Game) {
      // The scene shows the first coins by itself, see the real one.
      game.drainEvents();
    }
    handleEvents = (events: GameEvent[]) => stage.calls.push(...events.map((e) => `event ${e.type}`));
    update = (dt: number, flying: boolean) => stage.calls.push(`update ${dt} ${flying}`);
    render = () => stage.calls.push('render');
    syncCats = () => stage.calls.push('syncCats');
    refreshOutfit = () => stage.calls.push('refreshOutfit');
    catTop = () => ({});
    project = () => {
      stage.calls.push('project');
      return { x: 0, y: 0, visible: true };
    };
  },
}));

const SAVE = 'helgas-katzenspiel/save';
const RESUME = 'helgas-katzenspiel/resume-after-waiting';
const LOCK = 'helgas-katzenspiel/playing';

let app: App;
let page: HTMLElement;
let canvas: HTMLCanvasElement;
let locks: Locks;
let reload: ReturnType<typeof vi.fn>;
let confirm: ReturnType<typeof vi.fn<(question?: string) => boolean>>;
let sounds: string[];
/** The page does not end between two tests, so what the game listens to is forgotten here. */
let listening: [EventTarget, string, EventListener][];

function open(): App {
  app = new App(canvas, page);
  vi.spyOn(app.sound, 'play').mockImplementation((name) => {
    sounds.push(name);
  });
  vi.spyOn(app.sound, 'unlock').mockImplementation(() => {
    sounds.push('unlock');
  });
  return app;
}

/** Open the game and start to play. */
async function play(): Promise<Game> {
  open();
  await app.start();
  app.frame(0);
  forget();
  return app.game;
}

function forget(): void {
  sounds.length = 0;
  stage.calls.length = 0;
}

beforeEach(() => {
  vi.useFakeTimers({ now: 1_000_000 });
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  localStorage.clear();
  sessionStorage.clear();
  locks = new Locks().install();
  sounds = [];
  stage.calls.length = 0;
  Object.assign(stage.engine, { args: [], loop: null, delta: 16, resized: 0 });
  listening = [];
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target);
    vi.spyOn(target, 'addEventListener').mockImplementation((type: string, listener: unknown) => {
      listening.push([target, type, listener as EventListener]);
      add(type, listener as EventListener);
    });
  }
  reload = vi.spyOn(window.location, 'reload').mockImplementation(() => undefined);
  confirm = vi.fn(() => true);
  window.confirm = confirm;
  canvas = document.createElement('canvas');
  page = document.createElement('div');
  document.body.replaceChildren(canvas, page);
});

afterEach(() => {
  for (const [target, type, listener] of listening) target.removeEventListener(type, listener);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Press and let go. */
function tap(code: string, more: KeyboardEventInit = {}): boolean {
  const usual = press(window, code, more);
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
  return usual;
}
const toast = () => find(page, '.toast').textContent;
const saved = () => localStorage.getItem(SAVE);
const menus = () =>
  Object.entries({ shop: app.shop, cats: app.catsMenu, school: app.school, figure: app.figure, cook: app.cook })
    .filter(([, menu]) => menu.isOpen)
    .map(([name]) => name);
const onTitle = () => [page.classList.contains('on-title'), page.querySelectorAll('.title-screen').length];

describe('the title screen', () => {
  it('invites her to play', () => {
    open();
    expect(stage.engine.args).toEqual([canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true }, true]);
    expect(page.className).toBe('on-title');
    expect(outline(find(page, '.title-screen'))).toMatchInlineSnapshot(`
      [
        "div.title-screen",
        "  div.title-card",
        "    div.title-cats "🐱 🐈 🐱"",
        "    h1 "Helgas Katzenspiel"",
        "    p "Streichle deine Katzen, zaubere Glitzer und sammle Münzen!"",
        "    button "Los geht’s!"",
        "    div.title-hint "oder Enter drücken"",
      ]
    `);
  });

  it('lets her go on or start again when there is a saved game', async () => {
    (await play()).earn(5);
    tap('KeyS');
    page.replaceChildren();
    open();
    expect(texts(page, '.title-screen button')).toEqual(['Weiterspielen', 'Neues Spiel beginnen']);
    expect(find(page, '.title-new').className).toBe('title-new');
    expect(app.game.money).toBe(5);
  });

  it.each(['button', 'Enter', 'Space'])('starts with %s', async (how) => {
    open();
    if (how === 'button') button(page, 'Los geht’s!').click();
    else expect(press(window, how)).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(onTitle()).toEqual([false, 0]);
    expect(sounds).toEqual(['unlock']);
    expect([...locks.held]).toEqual([LOCK]);
  });

  it('does nothing with other keys, and leaves Enter on a button to the button', async () => {
    open();
    for (const key of ['KeyK', 'KeyM', 'ArrowLeft', 'KeyS']) tap(key);
    for (const key of ['Enter', 'NumpadEnter', 'Space']) expect(press(button(page, 'Los geht’s!'), key)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(onTitle()).toEqual([true, 1]);
    expect([menus(), toast(), saved()]).toEqual([[], '', null]);
  });

  it('keeps everybody still until she starts', () => {
    open();
    const step = vi.spyOn(app.game, 'step');
    press(window, 'ArrowRight');
    app.frame(0.02);
    expect(step.mock.calls).toEqual([[0, { left: false, right: false, jump: false, fly: false, pet: false, magic: false }]]);
    expect(stage.calls.filter((c) => c !== 'project')).toEqual(['update 0.02 false', 'render']);
  });
});

describe('the keys', () => {
  const NOTHING = {
    ...{ left: false, right: false, up: false, down: false, enter: false, jump: false, fly: false, pet: false, magic: false },
    ...{ feed: false, treat: false, toy: false, milk: false, feather: false, carry: false, backpack: false, seek: false },
  };
  /** What the rules get to know in the next frame. */
  function input(): Partial<Input> {
    const step = vi.spyOn(app.game, 'step').mockImplementation(() => undefined);
    app.frame(0.02);
    const [dt, seen] = step.mock.calls[0];
    expect(dt).toBe(0.02);
    expect(Object.keys(seen).sort()).toEqual(Object.keys(NOTHING).sort());
    step.mockRestore();
    return Object.fromEntries(Object.entries(seen).filter(([, on]) => on));
  }

  it.each([
    ['ArrowLeft', { left: true }, { left: true }],
    ['ArrowRight', { right: true }, { right: true }],
    ['ArrowUp', { up: true, enter: true }, { up: true }],
    ['ArrowDown', { down: true }, { down: true }],
    ['Space', { jump: true, fly: true }, { fly: true }],
    ['Enter', { pet: true }, {}],
    ['NumpadEnter', { pet: true }, {}],
    ['KeyZ', { magic: true }, {}],
    ['KeyY', { magic: true }, {}],
    ['Digit1', { feed: true }, {}],
    ['Numpad1', { feed: true }, {}],
    ['Digit2', { treat: true }, {}],
    ['Numpad2', { treat: true }, {}],
    ['Digit3', { toy: true }, {}],
    ['Numpad3', { toy: true }, {}],
    ['Digit4', { milk: true }, {}],
    ['Numpad4', { milk: true }, {}],
    ['Digit5', { feather: true }, {}],
    ['Numpad5', { feather: true }, {}],
    ['KeyN', { carry: true }, {}],
    ['KeyR', { backpack: true }, {}],
    ['KeyV', { seek: true }, {}],
  ])('%s does what it should, once or as long as it is held', async (code, first, later) => {
    await play();
    // The page must not scroll or press anything by itself.
    expect(press(window, code)).toBe(false);
    expect(input()).toEqual(first);
    press(window, code, { repeat: true });
    expect(input()).toEqual(later);
    window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    expect(input()).toEqual({});
  });

  it('leaves all other keys to the browser', async () => {
    await play();
    expect(tap('F5')).toBe(true);
    expect(tap('KeyQ')).toBe(true);
    expect([sounds, input()]).toEqual([[], {}]);
  });

  it('lets go of everything when the window loses the keyboard', async () => {
    await play();
    press(window, 'ArrowLeft');
    window.dispatchEvent(new Event('blur'));
    app.frame(0);
    expect(input()).toEqual({});
  });

  it('H hides the help, T switches the sound off and on', async () => {
    await play();
    tap('KeyH');
    expect(find(page, '.help').className).toBe('panel help hidden');
    tap('KeyT');
    expect([toast(), app.sound.muted]).toEqual(['Ton aus 🔇', true]);
    tap('KeyT');
    expect([toast(), app.sound.muted]).toEqual(['Ton an 🔊', false]);
    expect(sounds).toEqual(['unlock', 'click', 'unlock', 'click', 'unlock', 'click']);
    expect(input()).toEqual({});
  });

  it('S saves and says whether it worked', async () => {
    (await play()).earn(3);
    tap('KeyS');
    expect(toast()).toBe('Gespeichert! 💾 Beim nächsten Mal geht es genau hier weiter.');
    expect(JSON.parse(saved()!)).toMatchObject({ wardrobe: { money: 3 } });
    vi.stubGlobal('localStorage', {});
    tap('KeyS');
    vi.unstubAllGlobals();
    expect(toast()).toBe('Speichern klappt in diesem Browserfenster leider nicht.');
    expect(sounds).toEqual(['unlock', 'save', 'unlock', 'nope']);
  });
});

describe('the menus', () => {
  it.each([
    ['KeyK', 'shop', ['shopBell'], []],
    ['KeyM', 'cats', ['click'], ['click']],
    ['KeyF', 'figure', ['click'], ['click']],
  ])('%s opens and closes one, and holding it does not flicker', async (key, menu, opening, closing) => {
    await play();
    press(window, 'ArrowRight');
    forget();
    expect(press(window, key)).toBe(false);
    expect([menus(), sounds]).toEqual([[menu], ['unlock', ...opening]]);
    expect(press(window, key, { repeat: true })).toBe(false);
    expect(menus()).toEqual([menu]);
    forget();
    tap(key);
    expect([menus(), sounds]).toEqual([[], ['unlock', ...closing]]);
    // She does not run on after the menu.
    const step = vi.spyOn(app.game, 'step');
    app.frame(0.02);
    expect(step.mock.calls[0][1].right).toBe(false);
  });

  it('do not open on top of each other, only the figure replaces the others', async () => {
    await play();
    tap('KeyK');
    tap('KeyM');
    expect(menus()).toEqual(['shop']);
    tap('KeyF');
    expect(menus()).toEqual(['figure']);
    tap('KeyK');
    tap('KeyM');
    expect(menus()).toEqual(['figure']);
    tap('KeyF');
    tap('KeyM');
    tap('KeyK');
    expect(menus()).toEqual(['cats']);
    tap('KeyF');
    expect(menus()).toEqual(['figure']);
  });

  it('close with Esc, with a click only when there was one', async () => {
    await play();
    for (const key of ['KeyK', 'KeyM', 'KeyF']) {
      tap(key);
      forget();
      expect(tap('Escape')).toBe(false);
      expect([menus(), sounds]).toEqual([[], ['unlock', 'click']]);
    }
    forget();
    tap('Escape');
    expect(sounds).toEqual(['unlock']);
  });

  it('stop the girl and the cats, but not the picture', async () => {
    await play();
    press(window, 'ArrowRight');
    tap('KeyK');
    const step = vi.spyOn(app.game, 'step');
    // A key pressed in the menu belongs to the menu.
    expect([tap('ArrowRight'), tap('Enter'), tap('Digit1'), tap('KeyH')]).toEqual([true, true, true, true]);
    forget();
    app.frame(0.02);
    expect(step.mock.calls).toEqual([[0, { left: false, right: false, jump: false, fly: false, pet: false, magic: false }]]);
    expect(stage.calls.filter((c) => c !== 'project')).toEqual(['update 0.02 false', 'render']);
    expect(find(page, '.help').className).toBe('panel help');
    app.shop.close();
    app.frame(0.02);
    expect(step.mock.calls[1]).toEqual([0.02, expect.objectContaining({ right: false, pet: false, feed: false })]);
  });

  it('S and T still work in the shop, but not in class or at the stove', async () => {
    await play();
    tap('KeyK');
    expect([tap('KeyS'), toast()]).toEqual([false, 'Gespeichert! 💾 Beim nächsten Mal geht es genau hier weiter.']);
    expect([tap('KeyT'), toast()]).toEqual([false, 'Ton aus 🔇']);
    app.shop.close();
    app.cook.open();
    tap('KeyT');
    tap('KeyF');
    expect([toast(), menus()]).toEqual(['Ton aus 🔇', ['cook']]);
    tap('Escape');
    expect(menus()).toEqual([]);
    app.school.open();
    tap('KeyT');
    tap('KeyK');
    expect([toast(), menus()]).toEqual(['Ton aus 🔇', ['school']]);
    tap('Escape');
    expect(menus()).toEqual([]);
  });

  it('redraw her and the cats after shopping, with the right sound', async () => {
    const game = await play();
    game.earn(103);
    app.shop.open('shop', 'clothes');
    const buy = (name: string) => {
      forget();
      const card = [...page.querySelectorAll('.shop-item')].find((c) => texts(c, '.shop-name')[0] === name)!;
      find(card, 'button').click();
      expect(stage.calls).toEqual(['refreshOutfit', 'syncCats']);
      return sounds;
    };
    expect(buy('Himmelblaues Shirt')).toEqual(['buy']);
    expect(buy('Rosa Shirt')).toEqual(['click']);
    app.shop.open('shop', 'cats');
    expect(buy('Neue Katze')).toEqual(['kitten']);
    expect(buy('Katzenfutter')).toEqual(['nope']);
    game.earn(10_000);
    while (game.buyCat());
    expect(buy('Neue Katze')).toEqual(['nope']);
  });

  it('redraw a cat at once, but click at most four times a second', async () => {
    await play();
    tap('KeyM');
    const slide = () => {
      forget();
      find(page, '.size-slider').dispatchEvent(new Event('input'));
      expect(stage.calls).toEqual(['syncCats']);
      return sounds.length;
    };
    vi.advanceTimersByTime(1000);
    expect(slide()).toBe(1);
    vi.advanceTimersByTime(250);
    expect(slide()).toBe(0);
    vi.advanceTimersByTime(251);
    expect(slide()).toBe(1);
  });

  it('redraw the figure with a click', async () => {
    await play();
    tap('KeyF');
    forget();
    button(page, 'Dutt').click();
    expect([stage.calls, sounds]).toEqual([['refreshOutfit'], ['click']]);
  });

  it('say how cooking went', async () => {
    const game = await play();
    game.wardrobe.pantry.apple = 1;
    app.cook.open();
    const cook = () => {
      const card = [...page.querySelectorAll('.cook .shop-item')].find((c) => texts(c, '.shop-name')[0] === 'Apfelschnitze')!;
      const b = button(card, 'Kochen');
      b.disabled = false;
      forget();
      b.click();
      return [toast(), sounds];
    };
    expect(cook()).toEqual(['', ['pour']]);
    app.cook.open();
    expect(cook()).toEqual(['Auf dem Tisch steht schon ein Essen. Iss es zuerst auf!', ['nope']]);
    game.meal = null;
    app.cook.open();
    expect(cook()).toEqual(['Dafür fehlt noch etwas — schau im Katzenladen (K) unter „Küche“.', ['nope']]);
  });
});

describe('school', () => {
  /** Do a whole lesson; each answer is right or wrong. */
  async function lesson(right: boolean[]): Promise<string[][]> {
    app.school.open();
    forget();
    find(page, '.level-btn').click();
    const heard = [[...sounds]];
    for (const ok of right) {
      forget();
      const [a, , b] = texts(page, '.school-sum')[0].split(' ');
      const answers = texts(page, '.answer-btn');
      const at = answers.indexOf(String(Number(a) + Number(b)));
      press(window, `Digit${1 + (ok ? at : (at + 1) % 4)}`);
      heard.push([...sounds]);
      forget();
      await vi.advanceTimersByTimeAsync(1700);
    }
    heard.push([...sounds]);
    return heard;
  }
  const RIGHT = ['unlock', 'found'];
  const WRONG = ['unlock', 'nope'];

  it('pays for a good grade, with a little magic for a very good one', async () => {
    const game = await play();
    expect(await lesson([true, true, true, true, false])).toEqual([['click'], RIGHT, RIGHT, RIGHT, RIGHT, WRONG, ['coin', 'magic']]);
    expect(game.money).toBe(7);
    expect((await lesson([true, true, true, false, false])).at(-1)).toEqual(['coin']);
    expect(game.money).toBe(12);
    expect((await lesson([false, false, false, false, false])).at(-1)).toEqual(['empty']);
    expect(game.money).toBe(12);
  });

  it('is followed by the way home', async () => {
    const game = await play();
    await lesson([true, true, true, true, true]);
    button(page, 'Nach Hause gehen').click();
    expect(game.girl.place).toBe('house');
  });
});

describe('what happens in the game', () => {
  let step: MockInstance<Game['step']>;

  beforeEach(async () => {
    const game = await play();
    game.cats[0].name = 'Mimi';
    game.cats[1].name = 'Felix';
    step = vi.spyOn(game, 'step').mockImplementation(() => undefined);
  });

  /** Let it happen; what is heard and what is said. */
  function after(...events: unknown[]): [string[], string] {
    find(page, '.toast').textContent = '';
    forget();
    vi.spyOn(app.game, 'drainEvents').mockReturnValueOnce(events as GameEvent[]);
    app.frame(0);
    expect(stage.calls.slice(0, events.length)).toEqual(events.map((e) => `event ${(e as GameEvent).type}`));
    return [[...sounds], toast()];
  }

  it.each([
    [{ type: 'coin' }, ['coin'], ''],
    [{ type: 'magic' }, ['magic'], ''],
    [{ type: 'jump' }, ['jump'], ''],
    [{ type: 'land' }, ['land'], ''],
    [{ type: 'feed' }, ['eat'], ''],
    [{ type: 'eatStart' }, ['eat'], ''],
    [{ type: 'bowlPlaced' }, ['pour', 'meow'], ''],
    [{ type: 'squabble', cat: 0, with: 1 }, ['hiss'], 'Mimi und Felix streiten sich ums Futter! 😾'],
    [{ type: 'squabble', cat: 0, with: 99 }, ['hiss'], 'Mimi und  streiten sich ums Futter! 😾'],
    [{ type: 'noSupply', supply: 'treat' }, ['nope'], 'Keine Leckerli mehr — im Katzenladen (K) gibt es neues!'],
    [{ type: 'toyThrow' }, ['throw'], ''],
    [{ type: 'toyPickup' }, ['pickUp'], ''],
    [{ type: 'noToy', reason: 'none' }, ['nope'], 'Du hast noch kein Spielzeug. Im Katzenladen (K) gibt es welches!'],
    [{ type: 'feather' }, ['twinkle', 'meow'], ''],
    [{ type: 'place' }, ['door'], ''],
    [{ type: 'search', spot: 'fridge', found: 1 }, ['found'], 'Eine Münze im Kühlschrank gefunden! 🪙'],
    [{ type: 'search', spot: 'fridge', found: 0 }, ['empty'], 'Im Kühlschrank ist gerade nichts. Später nochmal schauen!'],
    [{ type: 'bowls', milk: true, food: false, noFood: false }, ['pour'], 'Milch steht bereit! 🥛'],
    [{ type: 'bowls', milk: false, food: true, noFood: false }, ['pour'], 'Milch und Futter stehen bereit! Die Katzen kommen gleich. 🥛🥫'],
    [{ type: 'bowls', milk: false, food: false, noFood: false }, ['nope'], 'Die Schüsseln sind schon voll.'],
    [{ type: 'carry' }, ['pickUp'], ''],
    [{ type: 'backpackOut' }, ['pickUp'], ''],
    [{ type: 'drop' }, ['putDown'], ''],
    [{ type: 'backpackIn', cat: 0 }, ['putDown'], 'Mimi sitzt jetzt im Rucksack! 🎒'],
    [{ type: 'backpackFull' }, ['nope'], 'Der Rucksack ist voll — drei Katzen passen hinein.'],
    [{ type: 'noBackpack' }, ['nope'], 'Du hast keinen Rucksack an. Kauf einen im Katzenladen (K) und zieh ihn an!'],
    [{ type: 'seekStart' }, ['click'], 'Augen zu! Die Katzen verstecken sich … 1, 2, 3 …'],
    [{ type: 'seekGo' }, ['shopBell'], 'Ich komme! Such die Katzen hinter den Büschen! 🙈'],
    [{ type: 'found', cat: 1, left: 2 }, ['found'], 'Felix gefunden! Noch 2 versteckt.'],
    [{ type: 'seekDone', coins: 6 }, ['kitten'], 'Alle gefunden! 🎉 Du bekommst 6 Münzen.'],
    [{ type: 'seekStop' }, ['click'], 'Verstecken beendet.'],
    [{ type: 'seekNoCats' }, ['nope'], 'Zum Verstecken müssen Katzen draußen im Garten sein.'],
    [{ type: 'cooked', recipe: 'kakao' }, ['found'], 'Heißer Kakao steht auf dem Tisch! Zum Wohl! 🥤'],
    [{ type: 'meal', recipe: 'spiegelei', ok: true }, ['eat'], 'Lecker, Spiegelei! 😋 Jetzt kannst du eine Minute lang doppelt so hoch fliegen!'],
    [{ type: 'meal', recipe: 'spiegelei', ok: false }, ['nope'], 'Ohne Besteck geht das nicht — kauf Besteck im Katzenladen (K)! 🍴'],
    [{ type: 'kitten', cat: 0 }, ['kitten'], 'Ein Katzenbaby ist da! Es heißt Mimi. 🍼🐱'],
    [{ type: 'coinFaster', perCoin: 2 }, ['found'], 'Deine Katzen sind so glücklich! Jetzt gibt es schon alle 2 Herzen eine Münze. 💖🪙'],
    [{ type: 'newCat' }, [], ''],
    [{ type: 'coinSpawn' }, [], ''],
    [{ type: 'bowlGone' }, [], ''],
  ])('%j is heard and said', (event, heard, said) => {
    expect(after(event)).toEqual([heard, said]);
  });

  it('purrs for hearts, but not for every cat of a spell', () => {
    const hearts = (count: number) => ({ type: 'hearts', cat: 0, count });
    expect(after(hearts(2))[0]).toEqual(['heart', 'purr']);
    // One heart is a purr or a meow, by chance.
    expect(after(hearts(1))[0]).toEqual(['heart', 'meow']);
    vi.mocked(Math.random).mockReturnValue(0.49);
    expect(after(hearts(1))[0]).toEqual(['heart', 'purr']);
    expect(after(hearts(1), hearts(1), hearts(1), hearts(1))[0]).toEqual(['heart', 'purr', 'heart', 'purr', 'heart', 'heart']);
  });

  it.each([
    [{ type: 'openShop', tab: 'deco' }, 'shop', 'shopBell', ['🛍️ Katzenladen', '🏠 Deko']],
    [{ type: 'openWardrobe' }, 'shop', 'door', ['👗 Anziehschrank', '👗 Kleidung']],
    [{ type: 'openSchool' }, 'school', 'door', null],
    [{ type: 'openKitchen' }, 'cook', 'click', null],
  ])('%j opens a menu and stops her', (event, menu, sound, shown) => {
    press(window, 'ArrowLeft');
    expect(after(event)).toEqual([[sound], '']);
    expect(menus()).toEqual([menu]);
    if (shown) expect([texts(page, '.shop h2')[0], texts(page, '.shop-tab.active')[0]]).toEqual(shown);
    app.shop.close();
    app.school.close();
    app.cook.close();
    app.frame(0);
    expect(step.mock.lastCall![1].left).toBe(false);
  });

  it.each(['shop', 'catsMenu', 'school', 'figure', 'cook'] as const)('nobody moves while the menu "%s" is open, and she stands still afterwards', (menu) => {
    press(window, 'ArrowLeft');
    app[menu].open();
    app.frame(0.05);
    expect(step.mock.lastCall![0]).toBe(0);
    expect(step.mock.lastCall![1].left).toBe(false);
    app[menu].close();
    app.frame(0.05);
    expect(step.mock.lastCall![0]).toBe(0.05);
    expect(step.mock.lastCall![1].left).toBe(false);
  });

  it('twinkles while she flies, about five times a second', () => {
    app.game.girl.onGround = false;
    const fly = (dt: number) => {
      forget();
      app.frame(dt);
      return [sounds.length, stage.calls.find((c) => c.startsWith('update'))];
    };
    expect(fly(0.05)).toEqual([0, 'update 0.05 false']);
    press(window, 'Space');
    expect(fly(0.05)).toEqual([1, 'update 0.05 true']);
    expect(sounds).toEqual(['twinkle']);
    expect([fly(0.05), fly(0.05), fly(0.05), fly(0.05), fly(0.05)].map(([n]) => n)).toEqual([0, 0, 0, 0, 1]);
    app.game.girl.onGround = true;
    expect(fly(0.5)).toEqual([0, 'update 0.5 false']);
  });

  it('is drawn first and labelled afterwards', () => {
    forget();
    app.frame(0.02);
    expect(stage.calls.slice(0, 3)).toEqual(['update 0.02 false', 'render', 'project']);
  });
});

describe('the clock', () => {
  it('runs as fast as the screen, but never more than a twentieth of a second at once', () => {
    open();
    const frame = vi.spyOn(app, 'frame').mockImplementation(() => undefined);
    stage.engine.loop!();
    stage.engine.delta = 900;
    stage.engine.loop!();
    expect(frame.mock.calls).toEqual([[0.016], [0.05]]);
  });

  it('follows the size of the window, and the first click allows sound', () => {
    open();
    window.dispatchEvent(new Event('resize'));
    expect(stage.engine.resized).toBe(1);
    window.dispatchEvent(new Event('pointerdown'));
    expect(sounds).toEqual(['unlock']);
  });
});

describe('the game keeps itself', () => {
  const hide = (state: string) => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state as DocumentVisibilityState);
    document.dispatchEvent(new Event('visibilitychange'));
  };

  it('every 15 seconds', async () => {
    await play();
    vi.advanceTimersByTime(14_999);
    expect(saved()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(saved()).not.toBeNull();
    localStorage.clear();
    vi.advanceTimersByTime(15_000);
    expect(saved()).not.toBeNull();
  });

  it('when the tab is hidden or closed, but not when it is shown again', async () => {
    await play();
    hide('visible');
    expect(saved()).toBeNull();
    hide('hidden');
    expect(saved()).not.toBeNull();
    localStorage.clear();
    window.dispatchEvent(new Event('pagehide'));
    expect(saved()).not.toBeNull();
  });

  it('but not before she has started to play', () => {
    open();
    hide('hidden');
    vi.advanceTimersByTime(60_000);
    expect(saved()).toBeNull();
  });
});

describe('a new game', () => {
  it('starts from the beginning after asking, and nothing brings the old one back', async () => {
    await play();
    tap('KeyS');
    forget();
    button(page, '🔄 Neues Spiel').click();
    await vi.advanceTimersByTimeAsync(0);
    expect(sounds).toEqual(['click']);
    expect(confirm.mock.calls).toEqual([['Wirklich ganz von vorne anfangen? Alle Katzen, Münzen und Sachen sind dann weg.']]);
    expect(reload).toHaveBeenCalledOnce();
    window.dispatchEvent(new Event('pagehide'));
    vi.advanceTimersByTime(15_000);
    expect(saved()).toBeNull();
  });

  it('does not start when she says no', async () => {
    await play();
    tap('KeyS');
    confirm.mockReturnValue(false);
    button(page, '🔄 Neues Spiel').click();
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).not.toHaveBeenCalled();
    expect(saved()).not.toBeNull();
  });

  it('asks only once, and not while the game is about to start', async () => {
    localStorage.setItem(SAVE, '{}');
    open();
    const fresh = button(page, 'Neues Spiel beginnen');
    fresh.click();
    fresh.click();
    const start = app.start();
    expect(confirm).toHaveBeenCalledOnce();
    await start;
    await vi.advanceTimersByTimeAsync(0);
    expect(reload).toHaveBeenCalledOnce();
    expect(onTitle()).toEqual([true, 1]);
  });

  it('has to wait while another tab plays', async () => {
    localStorage.setItem(SAVE, '{}');
    locks.held.add(LOCK);
    open();
    button(page, 'Neues Spiel beginnen').click();
    await vi.advanceTimersByTimeAsync(0);
    expect(texts(page, '.title-card p')).toEqual(['Das Spiel ist schon in einem anderen Fenster geöffnet. Schließe es dort und versuche es dann noch mal. 🐾']);
    expect([reload.mock.calls.length, saved()]).toEqual([0, '{}']);
    button(page, '🔄 Neues Spiel').click();
    expect(confirm).toHaveBeenCalledOnce();
    // Once the other tab is closed she can play, with the old game.
    locks.held.clear();
    button(page, 'Noch mal versuchen').click();
    await vi.advanceTimersByTimeAsync(0);
    expect([onTitle(), saved()]).toEqual([[false, 0], '{}']);
  });

  it('is not possible in a browser without locks', async () => {
    localStorage.setItem(SAVE, '{}');
    locks.refuse = true;
    open();
    button(page, 'Neues Spiel beginnen').click();
    await vi.advanceTimersByTimeAsync(0);
    expect(texts(page, '.title-card p')).toEqual([
      'Dieses Browserfenster kann das Spiel gerade nicht sicher öffnen. Versuch es bitte in einem anderen Browser. 🐾',
    ]);
    expect([reload.mock.calls.length, saved()]).toEqual([0, '{}']);
  });
});

describe('a second tab', () => {
  it('waits without running, then plays when the first one is closed', async () => {
    locks.held.add(LOCK);
    open();
    await app.start();
    expect(onTitle()).toEqual([true, 1]);
    expect(outline(find(page, '.title-screen'))).toEqual([
      'div.title-screen',
      '  div.title-card',
      '    div.title-cats "🐱 🐈 🐱"',
      '    p "Das Spiel ist schon in einem anderen Fenster geöffnet. Schließe es dort und versuche es dann noch mal. 🐾"',
      '    button "Noch mal versuchen"',
    ]);
    expect([stage.engine.loop, sounds]).toEqual([null, ['door']]);
    forget();
    app.frame(0.02);
    tap('Enter');
    vi.advanceTimersByTime(15_000);
    expect([stage.calls, sounds, saved()]).toEqual([[], [], null]);
    // Still busy: the same message, only once.
    button(page, 'Noch mal versuchen').click();
    await vi.advanceTimersByTimeAsync(0);
    expect([onTitle(), sounds]).toEqual([[true, 1], ['unlock']]);

    locks.held.clear();
    button(page, 'Noch mal versuchen').click();
    await vi.advanceTimersByTimeAsync(0);
    expect(onTitle()).toEqual([false, 0]);
    stage.engine.delta = 900;
    forget();
    stage.engine.loop!();
    expect(stage.calls[0]).toBe('update 0.05 false');
    vi.advanceTimersByTime(15_000);
    expect(saved()).not.toBeNull();
  });

  it('explains a browser without locks', async () => {
    locks.refuse = true;
    open();
    await app.start();
    expect(texts(page, '.title-card p')).toEqual([
      'Dieses Browserfenster kann das Spiel gerade nicht sicher öffnen. Versuch es bitte in einem anderen Browser. 🐾',
    ]);
  });

  it('loads the page again when the first one has saved in the meantime, and then plays at once', async () => {
    open();
    localStorage.setItem(SAVE, '{}');
    await app.start();
    expect(reload).toHaveBeenCalledOnce();
    expect(onTitle()).toEqual([true, 1]);
    expect(sessionStorage.getItem(RESUME)).toBe('yes');
    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(0);

    page.replaceChildren();
    open();
    await vi.advanceTimersByTimeAsync(0);
    expect(onTitle()).toEqual([false, 0]);
    expect(sessionStorage.getItem(RESUME)).toBeNull();
  });

  it('also loads again when the browser forbids to remember that, and then shows the title', async () => {
    const denied = () => {
      throw new DOMException('no storage here', 'SecurityError');
    };
    vi.stubGlobal('sessionStorage', { getItem: denied, setItem: denied, removeItem: denied });
    try {
      open();
      localStorage.setItem(SAVE, '{}');
      await app.start();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(reload).toHaveBeenCalledOnce();
    expect(onTitle()).toEqual([true, 1]);
  });

  it('starts only once', async () => {
    open();
    await Promise.all([app.start(), app.start()]);
    await app.start();
    expect(onTitle()).toEqual([false, 0]);
    expect(reload).not.toHaveBeenCalled();
  });
});
