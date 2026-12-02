import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { createWorker, OEM, PSM } from 'tesseract.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const modelURL = 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/923915d4ced2a7235221788285785a29c4a42d4a';
const languages = { fr: 'fra', ar: 'ara' };
const fields = ['nom_entreprise', 'matricule_fiscal', 'adresse'];

function normalize(text) {
  return text.normalize('NFC')
    .replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/gu, ' ').trim() || null;
}

export async function createExtractor() {
  const workers = new Map();
  const models = process.env.OCR_MODEL_DIR;
  if (!models) await mkdir(join(root, 'models'), { recursive: true });
  async function workerFor(language) {
    if (!workers.has(language)) {
      const worker = await createWorker(language, OEM.LSTM_ONLY, {
        langPath: models ? resolve(models) : modelURL,
        cacheMethod: models ? 'none' : 'write',
        cachePath: join(root, 'models'),
        gzip: false,
      });
      workers.set(language, worker);
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE, user_defined_dpi: '150' });
    }
    return workers.get(language);
  }

  return {
    async read(image, language, idLanguage = 'eng') {
      if (!Object.hasOwn(languages, language)) throw new Error('Langue attendue : fr ou ar.');
      const { width, height } = await sharp(image).metadata();
      if (width !== 1120 || height !== 620) throw new Error('Image attendue : gabarit de 1 120 × 620 px.');

      const result = {};
      for (const [index, field] of fields.entries()) {
        const crop = await sharp(image)
          .extract({ left: 80, top: 199 + 130 * index, width: 960, height: 88 })
          .grayscale().linear(1.15, -12).png().toBuffer();
        const worker = await workerFor(field === 'matricule_fiscal' ? idLanguage : languages[language]);
        const { data } = await worker.recognize(crop);
        result[field] = normalize(data.text);
      }
      return result;
    },
    async close() {
      await Promise.all([...workers.values()].map((worker) => worker.terminate()));
    },
  };
}

export async function saveJSON(file, value) {
  await writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function main(args) {
  const [language, imageFile, outputFile] = args;
  if (!language || !imageFile) throw new Error('Usage : npm run ocr -- <fr|ar> <image> [sortie.json]');
  const extractor = await createExtractor();
  try {
    const result = await extractor.read(resolve(imageFile), language);
    if (outputFile) await saveJSON(resolve(outputFile), result);
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await extractor.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
