# Data Dash

A Three.js infinite runner. Help Jerry jump over files on a causeway through a tropical valley. Each file cleared earns 100 points. The third collision ends the run.

Play it at [damonsearle.github.io/Experiments](https://damonsearle.github.io/Experiments/).

## Run locally

```bash
npm install
npm run dev
```

Press Space, W or Arrow Up to start and jump. You can also tap or click the game. Press P or use the pause button to pause and resume. The game saves your best score in this browser when the run ends.

## Graphics

- `src/scenery.js` draws the sunset valley, animated lagoon, scrolling palms, foreground foliage and illuminated bridge. The deck scrolls at the same speed as the files.
- `src/jerry.js` loads the shared rig from `../shared/jerry` and adds a contact shadow. `src/main.js` controls lighting, camera framing and the idle, run and jump poses.
- `src/files.js` builds reusable file meshes and instanced particles for jumps, landings, hits and clears.
- `src/art` holds the WebP title, landscape and transparent palm strip. Vite bundles the images and character for deployment under `/Experiments/`.

Use `npm run build` to produce the release in `dist`.
