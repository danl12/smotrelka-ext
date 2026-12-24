import { getItemKey, readAge } from './grid';
import type { AgeRange } from './relative-date';

export interface Label {
  /** The video the label belongs to: YouTube reuses card elements. */
  key: string;
  /** Null for cards without a date, such as live streams. */
  age: AgeRange | null;
  /** When the label was first seen, Unix time in milliseconds. */
  seenAt: number;
}

/**
 * Reads the dates of YouTube cards and remembers when each one appeared. A
 * label stays as it was when the card was rendered, so its age has to be
 * counted from that moment.
 */
export class LabelReader {
  #known = new WeakMap<HTMLElement, Label & { text: string }>();

  read(item: HTMLElement): Label {
    const key = getItemKey(item);
    const text = item.textContent ?? '';
    const known = this.#known.get(item);
    if (known?.key === key && known.text === text) return known;

    const age = readAge(item);
    const isSameLabel = known?.key === key && known.age?.minAge === age?.minAge;
    const label = { key, text, age, seenAt: isSameLabel ? known.seenAt : Date.now() };
    this.#known.set(item, label);
    return label;
  }
}
