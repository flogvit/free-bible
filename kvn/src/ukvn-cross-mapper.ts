import type { UkvnMapper } from './ukvn-mapper.js';
import { divideVerse } from './ukvn-text-slicer.js';
import { UKVN_PART_SIZE, ukvnDecode } from './ukvn-types.js';

export interface CrossMapResult {
  tkvn: number;
  osmainKvn: number;
  partial: boolean;
}

export class CrossMapper {
  constructor(
    private source: UkvnMapper,
    private target: UkvnMapper,
  ) {}

  map(sourceTkvn: number): CrossMapResult {
    const osmainKvn = this.source.toKvn(sourceTkvn);
    const decoded = ukvnDecode(osmainKvn);
    const partial = decoded.part > 0;
    const targetTkvn = this.target.toTkvn(osmainKvn);
    return { tkvn: targetTkvn, osmainKvn, partial };
  }

  /**
   * Every whole verse of the target that a verse of the source stands in, in
   * order, however the two divide it. More than one: the text is divided between
   * them, see `divide`.
   */
  places(sourceTkvn: number): number[] {
    const places: number[] = [];
    for (const osmainKvn of this.source.allOf(sourceTkvn)) {
      const parts = this.target.partsOf(osmainKvn);
      for (const at of parts.length > 1 ? parts : [this.target.toTkvn(osmainKvn)]) {
        const whole = at - (at % UKVN_PART_SIZE);
        if (!places.includes(whole)) places.push(whole);
      }
    }
    return places;
  }

  /** The text of a verse at the verses of the target it stands in. */
  divide(sourceTkvn: number, text: string): { tkvn: number; text: string }[] {
    const places = this.places(sourceTkvn);
    const pieces = divideVerse(text, places.length, Math.max(0, places.indexOf(sourceTkvn)), this.source.allOf(sourceTkvn).length > 1);
    return places.map((tkvn, i) => ({ tkvn, text: pieces[i]! }));
  }
}
