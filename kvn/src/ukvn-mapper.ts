import type { UkvnMappingFile } from './ukvn-types.js';
import { UKVN_PART_SIZE } from './ukvn-types.js';

export class UkvnMapper {
  private kvnToTkvn = new Map<number, number>();
  private tkvnToKvn = new Map<number, number>();
  private allKvn = new Map<number, number[]>();
  readonly system: string;

  constructor(mapping: UkvnMappingFile) {
    this.system = mapping.system;
    for (const entry of mapping.map) this.kvnToTkvn.set(entry.kvnFrom, entry.tkvnFrom);

    // An osmain verse this translation has as several verses. Besides its parts
    // it may have an entry of its own (part 0), which says where the whole verse
    // is found; the verse it points to is still only one of the parts.
    const partOf = new Map<number, number>();
    for (const entry of mapping.map) {
      const { kvnFrom: whole, tkvnFrom } = entry;
      if (whole % UKVN_PART_SIZE !== 0 || !this.kvnToTkvn.has(whole + 1)) continue;
      let part = 1;
      while (this.kvnToTkvn.has(whole + part) && this.kvnToTkvn.get(whole + part) !== tkvnFrom) part++;
      // Only «1a -> 1» and «1 -> 2» are written: 2 is what comes after the parts.
      this.kvnToTkvn.set(whole + part, tkvnFrom);
      partOf.set(whole, whole + part);
    }
    const first = new Set(mapping.map.filter((entry) => !entry.order).map((entry) => entry.tkvnFrom));
    for (const entry of [...mapping.map].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
      const kvn = partOf.get(entry.kvnFrom) ?? entry.kvnFrom;
      const all = this.allKvn.get(entry.tkvnFrom);
      if (!all) this.allKvn.set(entry.tkvnFrom, [kvn]);
      else if (!all.includes(kvn)) all.push(kvn);
    }
    // `order: 1` with no `order: 0` beside it: the first of the verses is the one
    // with the same address, which needs no entry.
    for (const entry of mapping.map) {
      const all = this.allKvn.get(entry.tkvnFrom)!;
      if (entry.order > 0 && !first.has(entry.tkvnFrom) && !this.kvnToTkvn.has(entry.tkvnFrom) && all[0] !== entry.tkvnFrom) {
        all.unshift(entry.tkvnFrom);
      }
    }
    for (const [tkvn, all] of this.allKvn) this.tkvnToKvn.set(tkvn, all[0]!);
  }

  /** The verses an osmain verse is divided into here, in order; empty when it is not divided. */
  partsOf(kvn: number): number[] {
    const parts: number[] = [];
    if (kvn % UKVN_PART_SIZE === 0) {
      for (let at = this.kvnToTkvn.get(kvn + 1); at !== undefined; at = this.kvnToTkvn.get(kvn + parts.length + 1)) parts.push(at);
    }
    return parts;
  }

  /**
   * Every osmain verse, or part of one, that a verse of this translation holds,
   * in order. More than one when the translation has several verses as one.
   */
  allOf(tkvn: number): number[] {
    if (tkvn % UKVN_PART_SIZE === 0) {
      const parts: number[] = [];
      for (let all = this.allKvn.get(tkvn + 1); all; all = this.allKvn.get(tkvn + 1 + parts.length)) parts.push(all[0]!);
      if (parts.length > 1) return parts;
    }
    return this.allKvn.get(tkvn) ?? [this.toKvn(tkvn)];
  }

  toTkvn(kvn: number): number {
    const exact = this.kvnToTkvn.get(kvn);
    if (exact !== undefined) return exact;
    const part = kvn % UKVN_PART_SIZE;
    if (part > 0) {
      const base = this.kvnToTkvn.get(kvn - part);
      if (base !== undefined) return base + part;
    }
    return kvn;
  }

  toKvn(tkvn: number): number {
    const exact = this.tkvnToKvn.get(tkvn);
    if (exact !== undefined) return exact;
    const part = tkvn % UKVN_PART_SIZE;
    if (part > 0) {
      const base = this.tkvnToKvn.get(tkvn - part);
      if (base !== undefined) return base + part;
    }
    return tkvn;
  }

  get entryCount(): number {
    return this.kvnToTkvn.size;
  }
}
