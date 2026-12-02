import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import sharp from 'sharp';
import { createExtractor, saveJSON } from './ocr.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const resultsDir = join(root, 'results');
const formats = ['png_original', 'jpeg_degrade'];

function compare(expected, extracted) {
  const differences = Object.entries(expected)
    .filter(([field, value]) => extracted[field] !== value)
    .map(([field, value]) => ({ champ: field, attendu: value, obtenu: extracted[field] }));
  const total = Object.keys(expected).length;
  return { corrects: total - differences.length, total, ecarts: differences };
}

async function main() {
  const expected = JSON.parse(await readFile(join(root, 'fixtures', 'reference.json'), 'utf8'));
  const extractor = await createExtractor();
  await mkdir(resultsDir, { recursive: true });
  const measurement = {};
  try {
    for (const language of ['fr', 'ar']) {
      const image = await readFile(join(root, 'fixtures', `fiche-${language}.png`));
      const degraded = await sharp(image).blur(1.5).jpeg({ quality: 32 }).toBuffer();
      const original = await extractor.read(image, language);
      const stress = await extractor.read(degraded, language);
      await saveJSON(join(resultsDir, `${language}.json`), original);
      await saveJSON(join(resultsDir, `${language}-jpeg.json`), stress);
      measurement[language] = {
        png_original: compare(expected[language], original),
        jpeg_degrade: compare(expected[language], stress),
      };
      if (language === 'ar') {
        const arabicOnly = await extractor.read(image, language, 'ara');
        measurement.comparaison_matricule_arabe = {
          attendu: expected.ar.matricule_fiscal,
          modele_ara: arabicOnly.matricule_fiscal,
          modele_eng: original.matricule_fiscal,
        };
      }
    }
    measurement.global = {};
    for (const format of formats) {
      const corrects = measurement.fr[format].corrects + measurement.ar[format].corrects;
      const total = measurement.fr[format].total + measurement.ar[format].total;
      const precision = Math.round(1000 * corrects / total) / 10;
      measurement.global[format] = { corrects, total, precision_pourcent: precision };
      console.log(`${format} : ${corrects}/${total} (${precision} %)`);
    }
    await saveJSON(join(resultsDir, 'evaluation.json'), measurement);
  } finally {
    await extractor.close();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
