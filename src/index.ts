/**
 * tstransposer
 *
 * Zero-dependency TypeScript chord and song transposition library supporting both
 * DO-RE-MI (Spanish/Romance) and A-B-C (Anglo-Saxon) notations, diatonic target-key
 * enharmonic spelling, and mid-song `\key{...}` modulations.
 *
 * Shares its canonical music-theory specification (`spec/scales.json` & `spec/test-vectors.json`)
 * with `pytransposer` (https://github.com/bfrangi/pytransposer).
 */

import scalesSpec from "./scales.json" with { type: "json" };

export type ChordStyle = "abc" | "doremi";

export interface TransposerConfigOptions {
  sharp?: string;
  flat?: string;
}

export interface SongKeyOptions extends TransposerConfigOptions {
  preChord?: string;
  postChord?: string;
  chordStyleOut?: ChordStyle;
}

export interface TransposeChordOptions extends TransposerConfigOptions {
  toKey?: string | null;
  chordStyleOut?: ChordStyle;
}

export interface TransposeSongOptions extends TransposerConfigOptions {
  toKey?: string | "auto" | null;
  preChord?: string;
  postChord?: string;
  chordStyleOut?: ChordStyle;
  preKey?: string;
  postKey?: string;
  cleanKeyChangeSignals?: boolean;
}

export interface KeySegment {
  content: string;
  prepend: string;
  toKey: string;
}

function escapeRegExpCharClass(str: string): string {
  return str.replace(/[\\\]^-]/g, "\\$&");
}

function mapCanonicalAccidental(
  canonicalChord: string,
  sharp: string,
  flat: string,
): string {
  if (sharp === "#" && flat === "b") {
    return canonicalChord;
  }
  return canonicalChord
    .replace(/#/g, "\x00SHARP\x00")
    .replace(/b/g, "\x00FLAT\x00")
    .replace(/\x00SHARP\x00/g, sharp)
    .replace(/\x00FLAT\x00/g, flat);
}

function positiveMod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export class Transposer {
  public readonly sharp: string;
  public readonly flat: string;

  private readonly abcToDoremiMap: Record<string, string>;
  private readonly doremiToAbcMap: Record<string, string>;
  private readonly referenceAbc: string[];
  private readonly referenceDoremi: string[];
  private readonly keyToRefAbc: Record<string, string>;
  private readonly keyToRefDoremi: Record<string, string>;
  private readonly keyChordsAbcMap: Record<string, string[]>;
  private readonly accidentalStripRe: RegExp;
  private readonly accidentalFindRe: RegExp;
  private readonly chordTokenRe: RegExp;

  constructor(options: TransposerConfigOptions = {}) {
    this.sharp = options.sharp ?? "#";
    this.flat = options.flat ?? "b";

    this.abcToDoremiMap = { ...scalesSpec.abcToDoremi };
    this.doremiToAbcMap = {};
    for (const [abc, doremi] of Object.entries(this.abcToDoremiMap)) {
      this.doremiToAbcMap[doremi] = abc;
    }

    this.referenceAbc = scalesSpec.referenceAbcKeys.map((k) =>
      mapCanonicalAccidental(k, this.sharp, this.flat),
    );
    this.referenceDoremi = scalesSpec.referenceAbcKeys.map((k) => {
      const root = k[0]!;
      const acc = k.slice(1);
      return mapCanonicalAccidental(
        this.abcToDoremiMap[root]! + acc,
        this.sharp,
        this.flat,
      );
    });

    this.keyToRefAbc = {};
    this.keyToRefDoremi = {};
    for (const [rawK, refK] of Object.entries(scalesSpec.keyToReferenceAbc)) {
      const mappedRawAbc = mapCanonicalAccidental(rawK, this.sharp, this.flat);
      const mappedRefAbc = mapCanonicalAccidental(refK, this.sharp, this.flat);
      this.keyToRefAbc[mappedRawAbc] = mappedRefAbc;

      const rawDoremi = mapCanonicalAccidental(
        this.abcToDoremiMap[rawK[0]!]! + rawK.slice(1),
        this.sharp,
        this.flat,
      );
      const refDoremi = mapCanonicalAccidental(
        this.abcToDoremiMap[refK[0]!]! + refK.slice(1),
        this.sharp,
        this.flat,
      );
      this.keyToRefDoremi[rawDoremi] = refDoremi;
    }

    this.keyChordsAbcMap = {};
    for (const [keyName, scaleList] of Object.entries(scalesSpec.keyChordsAbc)) {
      const mappedKey = mapCanonicalAccidental(keyName, this.sharp, this.flat);
      this.keyChordsAbcMap[mappedKey] = scaleList.map((ch) =>
        mapCanonicalAccidental(ch, this.sharp, this.flat),
      );
    }

    const accClass = `[${escapeRegExpCharClass(this.sharp + this.flat)}]`;
    this.accidentalStripRe = new RegExp(accClass, "g");
    this.accidentalFindRe = new RegExp(accClass, "g");
    const keyRegexDoremi = `(?:DO|RE|MI|FA|SOL|LA|SI)${accClass}{0,2}`;
    const keyRegexAbc = `[ABCDEFG]${accClass}{0,2}`;
    this.chordTokenRe = new RegExp(`((?:${keyRegexDoremi})|(?:${keyRegexAbc}))`, "g");
  }

  public isAbc(chord: string): boolean {
    const clean = chord.replace(this.accidentalStripRe, "");
    return Object.prototype.hasOwnProperty.call(this.abcToDoremiMap, clean);
  }

  public isDoremi(chord: string): boolean {
    const clean = chord.replace(this.accidentalStripRe, "");
    return Object.prototype.hasOwnProperty.call(this.doremiToAbcMap, clean);
  }

  public chordStyle(chord: string): ChordStyle {
    if (this.isAbc(chord)) return "abc";
    if (this.isDoremi(chord)) return "doremi";
    throw new Error(`Invalid chord: ${chord}`);
  }

  public chordDoremiToAbc(chord: string): string {
    if (!this.isDoremi(chord)) {
      throw new Error(`Invalid chord: ${chord}`);
    }
    const accidentals = chord.match(this.accidentalFindRe) ?? [];
    const clean = chord.replace(this.accidentalStripRe, "");
    return this.doremiToAbcMap[clean]! + accidentals.join("");
  }

  public chordAbcToDoremi(chord: string): string {
    if (!this.isAbc(chord)) {
      throw new Error(`Invalid chord: ${chord}`);
    }
    const accidentals = chord.match(this.accidentalFindRe) ?? [];
    const clean = chord.replace(this.accidentalStripRe, "");
    return this.abcToDoremiMap[clean]! + accidentals.join("");
  }

  public chordToChordStyle(chord: string, chordStyleOut: ChordStyle = "abc"): string {
    const currentStyle = this.chordStyle(chord);
    if (chordStyleOut === currentStyle) return chord;
    return chordStyleOut === "abc"
      ? this.chordDoremiToAbc(chord)
      : this.chordAbcToDoremi(chord);
  }

  public keyToReference(key: string): string {
    if (this.isAbc(key)) {
      const ref = this.keyToRefAbc[key];
      if (!ref) throw new Error(`Invalid key: ${key}`);
      return ref;
    }
    if (this.isDoremi(key)) {
      const ref = this.keyToRefDoremi[key];
      if (!ref) throw new Error(`Invalid key: ${key}`);
      return ref;
    }
    throw new Error(`Invalid key: ${key}`);
  }

  public keyChords(key: string): string[] {
    if (this.isAbc(key)) {
      const scale = this.keyChordsAbcMap[key];
      if (!scale) throw new Error(`Invalid key: ${key}`);
      return scale;
    }
    if (this.isDoremi(key)) {
      const abcKey = this.chordDoremiToAbc(key);
      const scale = this.keyChordsAbcMap[abcKey];
      if (!scale) throw new Error(`Invalid key: ${key}`);
      return scale.map((ch) => this.chordAbcToDoremi(ch));
    }
    throw new Error(`Invalid key: ${key}`);
  }

  public expressChordInKey(
    chord: string,
    key: string,
    chordStyleOut: ChordStyle = "abc",
  ): string {
    const styledKey = this.chordToChordStyle(key, chordStyleOut);
    const styledChord = this.chordToChordStyle(chord, chordStyleOut);
    const refKeys =
      chordStyleOut === "abc" ? this.referenceAbc : this.referenceDoremi;
    const idx = refKeys.indexOf(styledChord);
    if (idx === -1) {
      throw new Error(`Invalid chord: ${chord}`);
    }
    return this.keyChords(styledKey)[idx]!;
  }

  public transposeChord(
    chord: string,
    halfTones: number,
    toKey: string | null = null,
    chordStyleOut: ChordStyle = "abc",
  ): string {
    const refChord = this.keyToReference(chord);
    const refKeys = this.isAbc(refChord)
      ? this.referenceAbc
      : this.referenceDoremi;
    const currentIndex = refKeys.indexOf(refChord);
    if (currentIndex === -1) {
      throw new Error(`Invalid chord: ${chord}`);
    }
    const nextIndex = positiveMod(currentIndex + halfTones, refKeys.length);
    const transposed = refKeys[nextIndex]!;
    if (toKey) {
      return this.expressChordInKey(transposed, toKey, chordStyleOut);
    }
    return this.chordToChordStyle(transposed, chordStyleOut);
  }

  public transposeChordGroup(
    line: string,
    halfTones: number,
    toKey: string | null = null,
    chordStyleOut: ChordStyle = "abc",
  ): string {
    const re = new RegExp(this.chordTokenRe.source, "g");
    return line.replace(re, (matchedChord) =>
      this.transposeChord(matchedChord, halfTones, toKey, chordStyleOut),
    );
  }

  public songKey(
    song: string,
    halfTones = 0,
    preChord = "\\\\\\[",
    postChord = "\\]",
    chordStyleOut: ChordStyle = "abc",
  ): string | null {
    const groupRe = new RegExp(
      `(${preChord})((?:(?!${postChord}).)*)(${postChord})`,
      "gs",
    );
    for (const groupMatch of song.matchAll(groupRe)) {
      const inner = groupMatch[2] ?? "";
      const tokenRe = new RegExp(this.chordTokenRe.source);
      const firstToken = tokenRe.exec(inner);
      if (firstToken?.[0]) {
        const refKey = this.keyToReference(firstToken[0]);
        const transposed = this.transposeChord(refKey, halfTones, null, chordStyleOut);
        return this.chordToChordStyle(transposed, chordStyleOut);
      }
    }
    return null;
  }

  public processKeyChange(
    currentKey: string | null,
    toKeySpec: string,
    halfTones = 0,
    chordStyleOut: ChordStyle = "abc",
  ): string {
    const numMatch = /([+-]?\d+)/.exec(toKeySpec);
    let resolvedKey = toKeySpec.trim();
    if (numMatch && currentKey) {
      const offset = parseInt(numMatch[1]!, 10);
      resolvedKey = this.transposeChord(currentKey, offset);
    }
    return this.transposeChord(
      this.keyToReference(resolvedKey),
      halfTones,
      null,
      chordStyleOut,
    );
  }

  public songKeySegments(
    song: string,
    toKey: string | null,
    halfTones = 0,
    clean = true,
    chordStyleOut: ChordStyle = "abc",
    preKey = "\\\\key\\{",
    postKey = "\\}",
  ): KeySegment[] | null {
    const keyChangeRe = new RegExp(
      `(${preKey})((?:(?!${postKey}).)*)(${postKey})`,
      "gs",
    );
    const matches = Array.from(song.matchAll(keyChangeRe));
    if (matches.length === 0 || !toKey) {
      return null;
    }

    const segments: KeySegment[] = [];
    const firstMatch = matches[0]!;
    const preKeyStr = firstMatch[1]!;
    const postKeyStr = firstMatch[3]!;

    segments.push({
      content: song.slice(0, firstMatch.index!),
      prepend: "",
      toKey: this.processKeyChange(toKey, toKey, halfTones, chordStyleOut),
    });

    let idx = firstMatch.index! + firstMatch[0].length;
    for (let i = 0; i < matches.length - 1; i++) {
      const m = matches[i]!;
      const nextM = matches[i + 1]!;
      const processedToKey = this.processKeyChange(
        toKey,
        m[2]!,
        halfTones,
        chordStyleOut,
      );
      const prepend = clean ? "" : `${preKeyStr}${processedToKey}${postKeyStr}`;
      segments.push({
        content: song.slice(idx, nextM.index!),
        prepend,
        toKey: processedToKey,
      });
      idx = nextM.index! + nextM[0].length;
    }

    const lastMatch = matches[matches.length - 1]!;
    const processedLastKey = this.processKeyChange(
      toKey,
      lastMatch[2]!,
      halfTones,
      chordStyleOut,
    );
    segments.push({
      content: song.slice(idx),
      prepend: clean ? "" : `${preKeyStr}${processedLastKey}${postKeyStr}`,
      toKey: processedLastKey,
    });

    return segments;
  }

  public transposeSong(
    song: string,
    halfTones = 0,
    options: Omit<TransposeSongOptions, "sharp" | "flat"> = {},
  ): string {
    const {
      toKey = null,
      preChord = "\\\\\\[",
      postChord = "\\]",
      chordStyleOut = "abc",
      preKey = "\\\\key\\{",
      postKey = "\\}",
      cleanKeyChangeSignals = true,
    } = options;

    const autoKeyNoTranspose = this.songKey(
      song,
      0,
      preChord,
      postChord,
      chordStyleOut,
    );

    const segments = this.songKeySegments(
      song,
      autoKeyNoTranspose,
      halfTones,
      cleanKeyChangeSignals,
      chordStyleOut,
      preKey,
      postKey,
    );

    if (segments) {
      return segments
        .map(
          (seg) =>
            seg.prepend +
            this.transposeSong(seg.content, halfTones, {
              toKey: seg.toKey,
              preChord,
              postChord,
              chordStyleOut,
              preKey,
              postKey,
              cleanKeyChangeSignals,
            }),
        )
        .join("");
    }

    const effectiveToKey =
      toKey === "auto"
        ? this.songKey(song, halfTones, preChord, postChord, chordStyleOut)
        : toKey;

    const groupRe = new RegExp(
      `(${preChord})((?:(?!${postChord}).)*)(${postChord})`,
      "gs",
    );
    return song.replace(
      groupRe,
      (_full, open: string, inner: string, close: string) =>
        open +
        this.transposeChordGroup(inner, halfTones, effectiveToKey, chordStyleOut) +
        close,
    );
  }
}

const defaultTransposer = new Transposer();

export function songKey(
  song: string,
  halfTones = 0,
  options: SongKeyOptions = {},
): string | null {
  const t =
    options.sharp || options.flat
      ? new Transposer({ sharp: options.sharp, flat: options.flat })
      : defaultTransposer;
  return t.songKey(
    song,
    halfTones,
    options.preChord ?? "\\\\\\[",
    options.postChord ?? "\\]",
    options.chordStyleOut ?? "abc",
  );
}

export function transposeChord(
  chord: string,
  halfTones: number,
  options: TransposeChordOptions = {},
): string {
  const t =
    options.sharp || options.flat
      ? new Transposer({ sharp: options.sharp, flat: options.flat })
      : defaultTransposer;
  return t.transposeChord(
    chord,
    halfTones,
    options.toKey ?? null,
    options.chordStyleOut ?? "abc",
  );
}

export function expressChordInKey(
  chord: string,
  key: string,
  chordStyleOut: ChordStyle = "abc",
  config: TransposerConfigOptions = {},
): string {
  const t =
    config.sharp || config.flat ? new Transposer(config) : defaultTransposer;
  return t.expressChordInKey(chord, key, chordStyleOut);
}

export function transposeChordGroup(
  line: string,
  halfTones: number,
  toKey: string | null = null,
  chordStyleOut: ChordStyle = "abc",
  config: TransposerConfigOptions = {},
): string {
  const t =
    config.sharp || config.flat ? new Transposer(config) : defaultTransposer;
  return t.transposeChordGroup(line, halfTones, toKey, chordStyleOut);
}

export function transposeSong(
  song: string,
  halfTones = 0,
  options: TransposeSongOptions = {},
): string {
  const t =
    options.sharp || options.flat
      ? new Transposer({ sharp: options.sharp, flat: options.flat })
      : defaultTransposer;
  return t.transposeSong(song, halfTones, options);
}
