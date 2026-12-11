/**
 * A small DOM overlay for the Story Mode name scheme.
 *
 * The game is a canvas, but three text fields are one place where the platform
 * keyboard is better than anything hand-drawn: typing your own name should use
 * the real keyboard, the real cursor and the real autofill. The overlay is
 * styled from the same palette as the canvas and removed when it resolves.
 */

import type { PlayerName } from '../game/campaign';

interface Suggestion {
  first: string;
  middle: string;
  last: string;
}

const SUGGESTIONS: Suggestion[] = [
  { first: 'Alexios', middle: '', last: 'of Macedon' },
  { first: 'Livia', middle: 'Aurelia', last: 'Felix' },
  { first: 'Idris', middle: 'ibn', last: 'Hassan' },
  { first: 'Eleanor', middle: 'Anne', last: 'Ashby' },
];

let styleInstalled = false;

function installStyle(): void {
  if (styleInstalled || typeof document === 'undefined') return;
  styleInstalled = true;
  const style = document.createElement('style');
  style.textContent = `
    .name-backdrop {
      position: fixed; inset: 0; z-index: 40;
      background: rgba(6,11,26,0.72);
      -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
      display: flex; align-items: center; justify-content: center;
      padding: 24px; pointer-events: auto;
      font-family: Inter, system-ui, sans-serif;
      animation: nameFade 220ms ease-out;
    }
    @keyframes nameFade { from { opacity: 0 } to { opacity: 1 } }
    .name-card {
      width: min(560px, 100%);
      background: linear-gradient(180deg, #16244a 0%, #101b36 100%);
      border: 1px solid rgba(212,175,55,0.28);
      border-radius: 24px;
      padding: 26px 26px 22px;
      box-shadow: 0 24px 80px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.04);
      color: #e8e2d4;
      animation: nameRise 260ms cubic-bezier(.2,.8,.2,1);
    }
    @keyframes nameRise { from { transform: translateY(18px) scale(.98); opacity: 0 } to { transform: none; opacity: 1 } }
    .name-kicker { font-size: 11px; letter-spacing: 2.4px; color: #d4af37; text-transform: uppercase; }
    .name-title { font-family: 'Playfair Display', Georgia, serif; font-size: 30px; margin: 6px 0 4px; color: #f4efe2; }
    .name-copy { font-size: 14px; line-height: 1.5; color: #9fb0cc; margin: 0 0 18px; }
    .name-fields { display: grid; grid-template-columns: 1.2fr 1fr 1.2fr; gap: 10px; }
    .name-fields label { display: flex; flex-direction: column; gap: 6px; font-size: 11px; letter-spacing: 1.4px; color: #8fa0be; text-transform: uppercase; }
    .name-fields input {
      width: 100%; box-sizing: border-box; background: rgba(10,17,40,0.72);
      border: 1px solid rgba(143,160,190,0.25); border-radius: 12px;
      color: #f0ebdf; font: 500 16px Inter, system-ui, sans-serif;
      padding: 12px 12px; outline: none; transition: border-color 160ms, box-shadow 160ms;
    }
    .name-fields input:focus { border-color: rgba(212,175,55,0.7); box-shadow: 0 0 0 3px rgba(212,175,55,0.12); }
    .name-suggest { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 20px; }
    .name-chip {
      background: rgba(74,111,165,0.16); border: 1px solid rgba(124,155,201,0.24);
      color: #c8d4e6; border-radius: 999px; padding: 7px 12px; font: 500 12px Inter, sans-serif;
      cursor: pointer; transition: background 160ms, border-color 160ms;
    }
    .name-chip:hover { background: rgba(74,111,165,0.28); border-color: rgba(212,175,55,0.4); }
    .name-actions { display: flex; gap: 10px; justify-content: flex-end; }
    .name-btn {
      border-radius: 999px; padding: 12px 20px; font: 700 13px Inter, sans-serif;
      letter-spacing: 1.2px; cursor: pointer; border: 1px solid transparent;
      transition: transform 120ms, filter 120ms;
    }
    .name-btn:active { transform: translateY(1px); }
    .name-btn.primary { background: #d4af37; color: #0a1128; }
    .name-btn.primary:hover { filter: brightness(1.06); }
    .name-btn.ghost { background: transparent; color: #9fb0cc; border-color: rgba(143,160,190,0.3); }
    .name-hint { margin-top: 12px; font-size: 11px; color: #74849f; }
  `;
  document.head.appendChild(style);
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** Ask for First / Middle / Last. Resolves null when the player backs out. */
export function askName(existing: PlayerName | null, figureName: string): Promise<PlayerName | null> {
  if (typeof document === 'undefined') return Promise.resolve(existing);
  installStyle();

  return new Promise((resolve) => {
    const backdrop = el('div', 'name-backdrop');
    const card = el('div', 'name-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.appendChild(el('div', 'name-kicker', 'STORY MODE'));
    card.appendChild(el('div', 'name-title', 'Who are you in this life?'));
    const copy = el(
      'p',
      'name-copy',
      `You will walk beside ${figureName}. Your name appears on the record and in the epilogue; the middle name is optional.`,
    );
    card.appendChild(copy);

    const fields = el('div', 'name-fields');
    const inputs: Record<keyof PlayerName, HTMLInputElement> = {
      first: document.createElement('input'),
      middle: document.createElement('input'),
      last: document.createElement('input'),
    };
    const labels: Array<[keyof PlayerName, string, string]> = [
      ['first', 'First name', 'Alexios'],
      ['middle', 'Middle', 'optional'],
      ['last', 'Last name', 'of Macedon'],
    ];
    for (const [key, label, placeholder] of labels) {
      const wrap = el('label');
      wrap.textContent = label;
      const input = inputs[key];
      input.type = 'text';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.placeholder = placeholder;
      input.maxLength = 28;
      if (existing?.[key]) input.value = existing[key];
      wrap.appendChild(input);
      fields.appendChild(wrap);
    }
    card.appendChild(fields);

    const suggest = el('div', 'name-suggest');
    SUGGESTIONS.forEach((s) => {
      const chip = el('button', 'name-chip', `${s.first} ${s.middle} ${s.last}`.replace(/\s+/g, ' '));
      chip.type = 'button';
      chip.addEventListener('click', () => {
        inputs.first.value = s.first;
        inputs.middle.value = s.middle;
        inputs.last.value = s.last;
        inputs.first.focus();
      });
      suggest.appendChild(chip);
    });
    card.appendChild(suggest);

    const actions = el('div', 'name-actions');
    const cancel = el('button', 'name-btn ghost', 'BACK');
    cancel.type = 'button';
    const begin = el('button', 'name-btn primary', 'BEGIN THIS LIFE');
    begin.type = 'button';
    actions.append(cancel, begin);
    card.appendChild(actions);
    card.appendChild(el('div', 'name-hint', 'Names stay on this device. Nothing is uploaded.'));

    let settled = false;
    const close = (value: PlayerName | null) => {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKey);
      backdrop.remove();
      resolve(value);
    };
    const submit = () => {
      const name = {
        first: inputs.first.value.trim(),
        middle: inputs.middle.value.trim(),
        last: inputs.last.value.trim(),
      };
      if (!name.first) {
        inputs.first.focus();
        inputs.first.style.borderColor = 'rgba(227,160,145,0.8)';
        return;
      }
      if (!name.last) {
        inputs.last.focus();
        inputs.last.style.borderColor = 'rgba(227,160,145,0.8)';
        return;
      }
      close(name);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(null);
      if (e.key === 'Enter') submit();
    };

    begin.addEventListener('click', submit);
    cancel.addEventListener('click', () => close(null));
    document.addEventListener('keydown', onKey);

    backdrop.appendChild(card);
    (document.getElementById('dom-layer') ?? document.body).appendChild(backdrop);
    inputs.first.focus();
  });
}
