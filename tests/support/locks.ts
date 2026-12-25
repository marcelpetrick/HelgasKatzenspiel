// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** The Web Locks API, as far as the game uses it: one holder per name, and nobody waits for a lock. */
export class Locks {
  readonly held = new Set<string>();
  /** Set to let every request fail, as some private windows do. */
  refuse = false;

  request = async (name: string, options: { ifAvailable: boolean }, use: (lock: object | null) => Promise<void>): Promise<void> => {
    if (!options.ifAvailable) throw new Error('waiting for a lock is not expected');
    await Promise.resolve();
    if (this.refuse) throw new DOMException('locks are not allowed here', 'SecurityError');
    if (this.held.has(name)) return use(null);
    this.held.add(name);
    try {
      await use({ name });
    } finally {
      this.held.delete(name);
    }
  };

  /** Put these locks into the browser of the test. */
  install(): this {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: this });
    return this;
  }
}
