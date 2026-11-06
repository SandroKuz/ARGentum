// Render GLBs to transparent PNGs with model-viewer in headless Chromium.
// Подготовка: папка с render-models.html (как index.html), model-viewer.min.js из
// node_modules/@google/model-viewer/dist и копиями public/models/*.glb в models/;
// раздать её статикой (npx http-server -p 8765 -s .).
// usage: node tools/render-models.cjs http://127.0.0.1:8765 <outDir>
// Затем: bash tools/trim-models.sh <outDir>
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const [base, out] = process.argv.slice(2);
const jobs = [
  // file, list of [name, orbit]
  ['russian_entrance_door', [['front', '0deg 90deg auto'], ['q', '-22deg 88deg auto']]],
  ['door_with_frame', [['front', '0deg 90deg auto'], ['q', '-22deg 88deg auto']]],
  ['wooden_door', [['front', '0deg 90deg auto'], ['q', '-22deg 88deg auto']]],
  ['painted_wooden_door__gameready_pbr', [['front', '0deg 90deg auto'], ['q', '-22deg 88deg auto']]],
  ['door_723', [['front', '0deg 90deg auto'], ['q', '-22deg 88deg auto']]],
  ['sofa', [['front', '0deg 80deg auto'], ['q', '-30deg 75deg auto'], ['q2', '30deg 75deg auto']]],
  ['chair', [['front', '0deg 80deg auto'], ['q', '-35deg 75deg auto'], ['q2', '35deg 75deg auto']]],
];
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1000, height: 1000 }, deviceScaleFactor: 2 });
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
  await page.goto(base + '/index.html');
  await page.waitForFunction(() => customElements.get('model-viewer'));
  const dims = {};
  for (const [file, views] of jobs) {
    await page.evaluate(async (src) => {
      const mv = document.getElementById('mv');
      const loaded = new Promise((r) => mv.addEventListener('load', r, { once: true }));
      mv.src = src;
      await loaded;
    }, `models/${file}.glb`);
    dims[file] = await page.evaluate(() => { const d = document.getElementById('mv').getDimensions(); return { x: d.x, y: d.y, z: d.z }; });
    for (const [name, orbit] of views) {
      await page.evaluate(async (o) => {
        const mv = document.getElementById('mv');
        mv.cameraOrbit = o; mv.cameraTarget = 'auto auto auto'; mv.fieldOfView = '20deg';
        mv.jumpCameraToGoal();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        await new Promise((r) => setTimeout(r, 600));
      }, orbit);
      await page.locator('#mv').screenshot({ path: `${out}/${file}__${name}.png`, omitBackground: true });
      console.log('rendered', file, name);
    }
  }
  fs.writeFileSync(`${out}/dimensions.json`, JSON.stringify(dims, null, 2));
  console.log(JSON.stringify(dims));
  await browser.close();
})();
