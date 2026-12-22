# Reading Fluency & Maze Scorer

A classroom tool for scoring oral reading fluency and maze assessments on an iPad or computer.

- `index.html`: home page with both scorers
- `reading.html`: reading fluency scorer (errors, self-corrections, last word read, accuracy, WCPM)
- `maze.html`: maze scorer (opens a maze PDF, answer key, adjusted score)

Also here: [`poet/`](poet/), Stray Line, a separate notebook app for poets.

Everything runs in the browser. Student names and scores are never saved or sent anywhere.
After the first visit, the site works offline (`sw.js`), and it can be added to an iPad Home Screen (`manifest.webmanifest`).

The maze scorer includes PDF.js by Mozilla (Apache License 2.0).
Not affiliated with or endorsed by the University of Oregon, Amplify, or DIBELS®.
