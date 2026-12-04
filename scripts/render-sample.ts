// Renders fixture lessons to PDF from Node to verify the engine: npm run render:sample
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { loadFontSet } from '../src/doc/fonts';
import { layoutLesson } from '../src/doc/layout';
import { renderPdf } from '../src/doc/pdf';
import { CLASSIC_TEMPLATE } from '../src/doc/template';
import { SAMPLE_LESSON, SHORT_LESSON, longLesson } from '../src/doc/fixtures/sampleLesson';

const fonts = await loadFontSet(async (f) => new Uint8Array(readFileSync(`public/fonts/${f}`)));
const persona = new Uint8Array(readFileSync('public/brand/persona-512.png'));
const logo = new Uint8Array(readFileSync('public/brand/school-logo.png'));
mkdirSync('sample-output', { recursive: true });
for (const [name, doc] of [['sample', SAMPLE_LESSON], ['long', longLesson()], ['short', SHORT_LESSON]] as const) {
  const layout = layoutLesson(doc, CLASSIC_TEMPLATE, fonts);
  const bytes = await renderPdf(layout, fonts, { persona, logo }, { title: doc.meta.title, author: doc.meta.teacher });
  writeFileSync(`sample-output/${name}.pdf`, bytes);
  writeFileSync(`sample-output/${name}.layout.json`, JSON.stringify(layout));
  console.log(name, 'pages:', layout.pages.length, 'bytes:', bytes.length);
}
