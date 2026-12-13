// Emberfall Tactics — entry build step.
// Copies the static game and its screenshots into the output directory,
// then asks the kit to build dossier.json describing them.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

async function main(): Promise<void> {
  mkdirSync(outputDir, { recursive: true });

  const gameSource = join(repoRoot, 'game');
  if (!existsSync(join(gameSource, 'index.html'))) {
    throw new Error(`game/index.html not found under ${gameSource}`);
  }
  cpSync(gameSource, join(outputDir, 'game'), { recursive: true });

  const shotsSource = join(repoRoot, 'screenshots');
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(shotsSource)) {
    cpSync(shotsSource, join(outputDir, 'screenshots'), { recursive: true });
  }

  // Verified vendor shape: buildDossier(outputDir, caps) returns the
  // canonical dossier JSON (string or bytes) to write as dossier.json.
  try {
    const result: unknown = await buildDossier(outputDir, caps);
    if (typeof result === 'string') {
      writeFileSync(join(outputDir, 'dossier.json'), result, 'utf8');
    } else if (result instanceof Uint8Array) {
      writeFileSync(join(outputDir, 'dossier.json'), result);
    } else {
      throw new Error(
        `buildDossier returned unexpected type: ${
          result === null ? 'null' : typeof result
        }`,
      );
    }
  } catch (error) {
    console.error(
      `buildDossier(outputDir, caps) failed for outputDir=${outputDir} caps=${JSON.stringify(caps)}: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    process.exitCode = 1;
    return;
  }
  console.log(`Emberfall Tactics copied to ${outputDir} with dossier.json`);
}

main().catch((error: unknown) => {
  console.error(
    `main.ts failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
