# Stray Line

A private notebook for poets, made for iPhone. It runs in the browser and installs from Safari with Share, then Add to Home Screen.

- Notebook: syllables counted in the margin, rhyme scheme lettered on the right, rhyme finder, voice recordings
- Lines: a place for lines without a poem yet
- Today: a prompt for each day (100 prompts, paired with 21 constraints)
- Forms: 25 forms with rules, an example, and line-by-line help while writing
- Calls: open calls from `calls.json`

Poems, lines and recordings are stored only on the device (IndexedDB). There is no server. Backups are files the poet saves.

## Updating

- **Open calls:** edit `calls.json` and set `checked` to today's date. Phones fetch it whenever they are online. Past deadlines hide themselves.
- **Anything else:** also raise the number in `CACHE` at the top of `sw.js`, or phones will keep the old version.

## Credits

`words.txt` is derived from the CMU Pronouncing Dictionary, Copyright (C) 1993-2015 Carnegie Mellon University, all rights reserved, used under its BSD-style license, which provides it "as is" without warranty. The words offered as rhymes are filtered with SCOWL (Copyright Kevin Atkinson) and ordered by frequency in SUBTLEX-US.
