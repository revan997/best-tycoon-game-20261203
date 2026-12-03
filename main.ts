// main.ts — salin game/ + screenshots/ ke $MAKEFUN_OUTPUT_DIR lalu tulis dossier.json.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const REPO = fileURLToPath(new URL('.', import.meta.url));
const OUT = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  mkdirSync(OUT, { recursive: true });
  cpSync(join(REPO, 'game'), join(OUT, 'game'), { recursive: true });
  cpSync(join(REPO, 'screenshots'), join(OUT, 'screenshots'), { recursive: true });
  writeFileSync(join(OUT, 'dossier.json'), buildDossier(OUT, CAPS));
  console.log(`dossier written: ${join(OUT, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: DossierError (${err.limit ?? 'no limit'}): ${err.message}`);
  } else {
    console.error(`main.ts: ${err instanceof Error ? err.message : String(err)}`);
  }
  process.exit(1);
}
