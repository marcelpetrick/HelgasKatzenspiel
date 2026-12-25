// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Sound, type SoundName } from '../src/audio';
import { Speaker } from './support/speaker';

beforeEach(() => {
  vi.stubGlobal('AudioContext', Speaker);
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Speaker.made.length = 0;
  Speaker.state = 'running';
});

function unlocked(): { sound: Sound; speaker: Speaker } {
  const sound = new Sound();
  sound.unlock();
  return { sound, speaker: Speaker.made.at(-1)! };
}

/** What one sound plays: every voice with its waves, times (it starts at 10 s) and volume. */
function voices(name: SoundName, random = 0.5): string[] {
  const { sound, speaker } = unlocked();
  vi.mocked(Math.random).mockReturnValue(random);
  sound.play(name);
  return speaker.heard();
}

describe('the sounds', () => {
  it('plays a coin as two bright notes', () => {
    expect(voices('coin')).toEqual([
      'square 988 at 10, glide to 988 by 10.08 (10 to 10.13) > lowpass 3000 Q 1 > volume 0.0001 at 10, glide to 0.1 by 10.02, glide to 0.0001 by 10.08 > out',
      'square 1319 at 10.07, glide to 1319 by 10.42 (10.07 to 10.47) > lowpass 3000 Q 1 > volume 0.0001 at 10.07, glide to 0.1 by 10.09, glide to 0.0001 by 10.42 > out',
    ]);
  });

  it('gives every sound its own notes', () => {
    const names: SoundName[] = [
      ...(['meow', 'purr', 'heart', 'magic', 'jump', 'land', 'twinkle', 'door', 'shopBell', 'buy', 'nope'] as const),
      ...(['eat', 'pour', 'pickUp', 'putDown', 'kitten', 'found', 'empty', 'throw', 'save', 'hiss', 'click'] as const),
    ];
    const { sound, speaker } = unlocked();
    const heard = names.map((name) => {
      sound.play(name);
      return [name, speaker.heard()];
    });
    expect(Object.fromEntries(heard)).toMatchSnapshot();
  });

  it('varies the voice of a cat, the hearts and the glitter a little', () => {
    const start = (name: SoundName, random: number) => /^\w+ ([\d.]+) at 10, \w+ to ([\d.]+)/.exec(voices(name, random)[0])!.slice(1).map(Number);
    expect([start('meow', 0), start('meow', 0.9)]).toEqual([
      [468, 702],
      [613.8, 920.7],
    ]);
    expect([start('heart', 0), start('heart', 1)]).toEqual([
      [880, 1500],
      [1080, 1700],
    ]);
    expect([start('twinkle', 0), start('twinkle', 1)]).toEqual([
      [1800, 2600],
      [3200, 3400],
    ]);
  });
});

describe('the speaker', () => {
  it('is only opened by a key or a click, and only once', () => {
    const sound = new Sound();
    sound.play('coin');
    expect(Speaker.made).toHaveLength(0);
    sound.unlock();
    sound.unlock();
    expect(Speaker.made).toHaveLength(1);
    expect(Speaker.made[0].resumed).toBe(0);
  });

  it('wakes up again after the browser has put it to sleep', () => {
    Speaker.state = 'suspended';
    const { sound, speaker } = unlocked();
    expect(speaker.resumed).toBe(0);
    sound.unlock();
    expect(speaker.resumed).toBe(1);
  });

  it('plays at half volume through a limiter, with noise from -1 to 1', () => {
    vi.mocked(Math.random).mockReturnValueOnce(0).mockReturnValueOnce(1).mockReturnValueOnce(0.75);
    const { speaker } = unlocked();
    const [, limiter] = speaker.parts;
    expect(speaker.master.gain.value).toBe(0.5);
    expect(speaker.master.outputs).toEqual([limiter]);
    expect([limiter.kind, limiter.threshold.value, limiter.ratio.value]).toEqual(['compressor', -12, 8]);
    expect(limiter.outputs).toEqual([speaker.destination]);
    expect([...speaker.noise]).toEqual([-1, 1, 0.5, 0, 0, 0, 0, 0]);
  });

  it('gets silent and loud again', () => {
    const { sound, speaker } = unlocked();
    expect(sound.toggleMute()).toBe(true);
    expect(sound.muted).toBe(true);
    expect(speaker.master.gain.value).toBe(0);
    sound.play('magic');
    expect(speaker.heard()).toEqual([]);
    expect(sound.toggleMute()).toBe(false);
    expect(speaker.master.gain.value).toBe(0.5);
    sound.play('click');
    expect(speaker.heard()).toHaveLength(1);
  });

  it('can be muted before there is any sound', () => {
    const sound = new Sound();
    expect(sound.toggleMute()).toBe(true);
    sound.unlock();
    sound.play('coin');
    expect(Speaker.made[0].heard()).toEqual([]);
  });

  it('is asked for again after the browser refused it', () => {
    const refuse = vi.fn(() => {
      throw new DOMException('no sound', 'NotSupportedError');
    });
    vi.stubGlobal('AudioContext', refuse);
    const sound = new Sound();
    sound.unlock();
    sound.play('coin');
    vi.stubGlobal('AudioContext', Speaker);
    sound.unlock();
    sound.play('coin');
    expect(Speaker.made[0].heard()).toHaveLength(2);
  });

  it('stays quiet when it could only be set up by half', () => {
    const broken = new Speaker();
    broken.createGain = () => {
      throw new DOMException('no gain', 'NotSupportedError');
    };
    vi.stubGlobal(
      'AudioContext',
      vi.fn(function () {
        return broken;
      }),
    );
    const sound = new Sound();
    expect(() => {
      sound.unlock();
    }).toThrow('no gain');
    for (const name of ['click', 'throw', 'meow', 'purr'] as const) sound.play(name);
    expect(broken.parts).toEqual([]);
  });
});
