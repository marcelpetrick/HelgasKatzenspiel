// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * Babylon draws the signs on a 2D canvas, which Node does not have. This one writes down what is painted
 * on it. Importing this file is enough; a whole browser page would only slow the scene tests down.
 */

/** Numbers short enough to read, without the last digits that differ between processors. */
export function short(value: number): number {
  const rounded = Math.round(value * 1000) / 1000;
  return rounded === 0 ? 0 : rounded;
}

const show = (value: unknown): string => String(typeof value === 'number' ? short(value) : value);

export class Canvas {
  width = 0;
  height = 0;
  /** What was painted, one line per call or property. */
  readonly painted: string[] = [];
  private readonly context = new Proxy(
    { canvas: this },
    {
      get: (own: Record<string, unknown>, name) =>
        name in own
          ? own[String(name)]
          : (...args: unknown[]) => {
              this.painted.push(`${String(name)}(${args.map(show).join(', ')})`);
            },
      set: (_, name, value) => {
        this.painted.push(`${String(name)} = ${show(value)}`);
        return true;
      },
    },
  );

  getContext(): unknown {
    return this.context;
  }
}

Object.defineProperty(globalThis, 'document', {
  configurable: true,
  writable: true,
  value: {
    createElement: (tag: string) => {
      if (tag !== 'canvas') throw new Error(`the scene should only need a canvas, not <${tag}>`);
      return new Canvas();
    },
    // The engine lets go of the page when it is thrown away.
    removeEventListener: () => undefined,
  },
});
