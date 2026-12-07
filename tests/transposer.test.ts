import { describe, expect, it } from "vitest";
import vectors from "../spec/test-vectors.json" with { type: "json" };
import {
  type ChordStyle,
  Transposer,
  expressChordInKey,
  songKey,
  transposeChord,
  transposeChordGroup,
  transposeSong,
} from "../src/index.js";

describe("tstransposer specification test vectors", () => {
  const defaultTransposer = new Transposer();

  it("passes all chord style & notation conversion vectors", () => {
    for (const v of vectors.chordConversions) {
      if (v.fn === "chordDoremiToAbc") {
        expect(defaultTransposer.chordDoremiToAbc(v.input)).toBe(v.expected);
      } else if (v.fn === "chordAbcToDoremi") {
        expect(defaultTransposer.chordAbcToDoremi(v.input)).toBe(v.expected);
      } else if (v.fn === "chordStyle") {
        expect(defaultTransposer.chordStyle(v.input)).toBe(v.expected);
      }
    }
  });

  it("passes all expressChordInKey vectors", () => {
    for (const v of vectors.expressChordInKey) {
      expect(expressChordInKey(v.chord, v.key, v.style as ChordStyle)).toBe(
        v.expected,
      );
    }
  });

  it("passes all transposeChord vectors", () => {
    for (const v of vectors.transposeChord) {
      expect(
        transposeChord(v.chord, v.halfTones, {
          toKey: v.toKey,
          chordStyleOut: v.style as ChordStyle,
        }),
      ).toBe(v.expected);
    }
  });

  it("passes all songKey vectors", () => {
    for (const v of vectors.songKey) {
      expect(
        songKey(v.song, v.halfTones, {
          chordStyleOut: v.style as ChordStyle,
        }),
      ).toBe(v.expected);
    }
  });

  it("passes all transposeChordGroup vectors", () => {
    for (const v of vectors.transposeChordGroup) {
      expect(
        transposeChordGroup(
          v.line,
          v.halfTones,
          v.toKey,
          v.style as ChordStyle,
        ),
      ).toBe(v.expected);
    }
  });

  it("passes all transposeSong vectors (including \\key{} modulations and custom s/b config)", () => {
    for (const v of vectors.transposeSong) {
      expect(
        transposeSong(v.song, v.halfTones, v.options as Parameters<typeof transposeSong>[2]),
        v.name,
      ).toBe(v.expected);
    }
  });

  it("throws descriptive errors on invalid chords and keys", () => {
    expect(() => defaultTransposer.chordStyle("XYZ")).toThrow(/Invalid chord/);
    expect(() => defaultTransposer.chordDoremiToAbc("Eb")).toThrow(/Invalid chord/);
    expect(() => defaultTransposer.chordAbcToDoremi("DO")).toThrow(/Invalid chord/);
    expect(() => defaultTransposer.keyToReference("H#")).toThrow(/Invalid key/);
    expect(() => defaultTransposer.keyChords("C##")).toThrow(/Invalid key/);
  });

  it("round-trips all 12 semitone transpositions back to the initial key", () => {
    const sample = "\\[DO]Acuérdate, \\[SOL7/SI]oh Virgen Ma\\[LAm]ría \\[FA]amén";
    const key0 = songKey(sample, 0, { sharp: "s", flat: "b", chordStyleOut: "doremi" });
    const fullCycle = transposeSong(sample, 12, {
      toKey: key0,
      sharp: "s",
      flat: "b",
      chordStyleOut: "doremi",
    });
    expect(fullCycle).toBe(sample);
  });
});
