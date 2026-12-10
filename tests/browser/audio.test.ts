// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, expect, it, vi } from 'vitest';
import { Sound, type SoundName } from '../../src/audio';

const effects: Record<SoundName, true> = {
  meow: true,
  purr: true,
  heart: true,
  coin: true,
  magic: true,
  jump: true,
  land: true,
  twinkle: true,
  door: true,
  shopBell: true,
  buy: true,
  nope: true,
  eat: true,
  pour: true,
  pickUp: true,
  putDown: true,
  kitten: true,
  found: true,
  empty: true,
  throw: true,
  save: true,
  hiss: true,
  click: true,
};

function offlineSound(): { context: OfflineAudioContext; sound: Sound } {
  const context = new OfflineAudioContext(1, 44_100, 44_100);
  vi.stubGlobal(
    'AudioContext',
    vi.fn(function () {
      return context;
    }),
  );
  return { context, sound: new Sound() };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each(Object.keys(effects) as SoundName[])('renders the %s effect through Web Audio', async (name) => {
  const { context, sound } = offlineSound();
  sound.unlock();
  sound.play(name);
  const buffer = await context.startRendering();
  expect(buffer.getChannelData(0).some((sample) => Math.abs(sample) > 0.001)).toBe(true);
});

it('stays silent before unlock and while muted', async () => {
  const { context, sound } = offlineSound();
  sound.play('coin');
  expect(sound.toggleMute()).toBe(true);
  sound.unlock();
  sound.play('magic');
  const buffer = await context.startRendering();
  expect(buffer.getChannelData(0).every((sample) => sample === 0)).toBe(true);
  expect(sound.toggleMute()).toBe(false);
});

it('can retry when the browser initially refuses to create an audio context', () => {
  const context = new OfflineAudioContext(1, 44_100, 44_100);
  const create = vi.fn(function () {
    return context;
  });
  create.mockImplementationOnce(() => {
    throw new DOMException('Audio unavailable', 'NotSupportedError');
  });
  vi.stubGlobal('AudioContext', create);
  const sound = new Sound();
  expect(() => {
    sound.unlock();
  }).not.toThrow();
  sound.play('coin');
  sound.unlock();
  expect(create).toHaveBeenCalledTimes(2);
  const resume = vi.spyOn(context, 'resume').mockResolvedValue();
  sound.unlock();
  expect(resume).toHaveBeenCalledOnce();
});

it('skips sound effects safely when an audio graph could not be initialized', () => {
  const { context, sound } = offlineSound();
  vi.spyOn(context, 'createGain').mockImplementationOnce(() => {
    throw new DOMException('Gain unavailable', 'NotSupportedError');
  });
  expect(() => {
    sound.unlock();
  }).toThrow('Gain unavailable');
  expect(() => {
    for (const effect of ['click', 'throw', 'meow', 'purr'] as const) sound.play(effect);
  }).not.toThrow();
});
