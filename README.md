# Project Black

Drop into a brutalist carbon-slate combat testing arena as a Cyber-Runner armed with a 3-hit Mono-Edge blade, piercing Arc Rail, 360° Pulse Nova, and Phase Dash i-frames. Spawn articulated Chrome Skeletons on demand, tune full audio, graphics, and gameplay settings, and test isometric 3D ARPG combat feel in real time.

![Cyber-Runner facing Chrome Skeletons in the Project Black testing arena](project-black.jpg)

## [Download Project Black](../../releases/latest/download/ProjectBlack-Portable.zip)

1. Unpack the whole ZIP into a folder.
2. Start `Start-ProjectBlack.bat` on Windows (or `./start-project-black.sh` on macOS and Linux). There is nothing to install and no account to make.
3. Your browser opens straight into the combat testing room. Press `T` to spawn Chrome Skeletons and `ESC` for full settings.

**Want all Kraken Games Studio titles in one place?** Download **[Kraken Launcher](https://github.com/JohnTheKraken/kraken-launcher)** — Project Black comes pre-bundled inside.

**Need Node.js?** The portable build runs locally on [Node.js 20+](https://nodejs.org/).

Windows may say it protected your PC, because the build is not signed by a company it knows. If you trust it, choose **More info**, then **Run anyway**.

This is an early prototype build from **Kraken Games Studio**. Controls are also listed in `How to play.md` inside the ZIP.

<details>
<summary><strong>Development &amp; Source Scripts</strong></summary>

```bash
npm ci
npm run dev
```

- `npm run dev` — Start the Vite development server (`:5173`)
- `npm run build` — Type-check and build for production (`dist/`)
- `npm run typecheck` — Run `tsc --noEmit`
- `npm test` — Run Vitest unit tests
- `npm run preview` — Preview the production build

</details>
