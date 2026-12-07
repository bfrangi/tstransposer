# tstransposer

Zero-dependency TypeScript package for transposing chords and full songs between keys and converting between **`DO-RE-MI`** and **`A-B-C`** notations.

Shares its canonical music-theory specification (`spec/scales.json` & `spec/test-vectors.json`) with [`pytransposer`](https://github.com/bfrangi/pytransposer).

## Installation

```bash
# Directly from GitHub release tag
npm install github:bfrangi/tstransposer#v1.0.0

# Or from npm (once published)
npm install tstransposer
```

## Features

- Transpose single chords, chord groups (`DO#/RE`, `Bb4`), and full song sheets.
- Convert seamlessly between `DO-RE-MI` and `A-B-C` notations.
- Express transposed chords with musical enharmonic accuracy in any target key (`expressChordInKey` — e.g. `REb` in `FA` major vs `DO#` in `RE` major).
- Support mid-song key modulations via `\key{Eb}` or relative semitone shifts `\key{-3}`.
- Configurable accidental symbols (`sharp` / `flat`) and chord delimiters.

## Quick Usage

```ts
import { transposeChord, transposeSong, expressChordInKey } from "tstransposer";

transposeChord("F", 2, { toKey: "D", chordStyleOut: "doremi" });
// => "SOL"

expressChordInKey("DO#", "F", "doremi");
// => "REb"

transposeSong("Exa\\[DO#/RE]mple so\\[Bb4]ng", 3, {
  toKey: "F",
  chordStyleOut: "doremi",
});
// => "Exa\\[MI/FA]mple so\\[REb4]ng"
```

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

GPL-3.0-or-later — see [LICENSE](LICENSE).
