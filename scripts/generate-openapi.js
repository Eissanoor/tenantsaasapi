import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { generateOpenApiDocument } from '../src/docs/openapi.js';

async function main() {
  const document = generateOpenApiDocument();
  const outputDir = path.resolve('docs/contracts');
  const outputPath = path.join(outputDir, 'openapi.json');

  await mkdir(outputDir, { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  process.stdout.write(`Wrote ${outputPath}\n`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
