// SPDX-FileCopyrightText: 2026 Marcel Petrick <mail@marcelpetrick.it>
// SPDX-License-Identifier: GPL-3.0-or-later

/** Reads and uses a page the way a player does: what stands there, and pressing buttons. */

/** Attributes that say more than how an element is styled or what it says. */
const TELLING = ['type', 'title', 'aria-label', 'style', 'maxlength', 'min', 'max', 'step'];

/** An element and everything in it, one indented line each: tag, classes, text, attributes and state. */
export function outline(element: Element, depth = 0): string[] {
  const own = [...element.childNodes].filter((node) => node.nodeType === 3 && node.textContent).map((node) => node.textContent);
  const parts = [
    `${'  '.repeat(depth)}${element.tagName.toLowerCase()}${[...element.classList].map((name) => `.${name}`).join('')}`,
    ...own.map((text) => JSON.stringify(text)),
    ...TELLING.filter((name) => element.getAttribute(name)).map((name) => `[${name}: ${element.getAttribute(name) ?? ''}]`),
  ];
  if (element instanceof HTMLInputElement) parts.push(`= ${element.value}`);
  if (element instanceof HTMLButtonElement && element.disabled) parts.push('(disabled)');
  return [parts.join(' '), ...[...element.children].flatMap((child) => outline(child, depth + 1))];
}

export function find(root: ParentNode, selector: string): HTMLElement {
  const found = root.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`there is no ${selector}`);
  return found;
}

/** The texts of all elements for a selector, in order. */
export function texts(root: ParentNode, selector: string): string[] {
  return [...root.querySelectorAll(selector)].map((element) => element.textContent);
}

/** The button with exactly this text. */
export function button(root: ParentNode, text: string): HTMLButtonElement {
  const found = [...root.querySelectorAll('button')].filter((b) => b.textContent === text);
  if (found.length !== 1) throw new Error(`${found.length} buttons say "${text}"; there are: ${texts(root, 'button').join(' | ')}`);
  return found[0];
}

/** Press a key on an element (or the page); false when the page asked the browser not to react. */
export function press(target: EventTarget, code: string, more: KeyboardEventInit = {}): boolean {
  return target.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...more }));
}
