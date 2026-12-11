// Importa um .bpmn no bpmn-js (Modeler), relata avisos de importação,
// exporta o XML normalizado pelo próprio bpmn-js, o SVG e um PNG em alta resolução.
// Uso: node render.js entrada.bpmn saida.bpmn saida.svg saida.png [escala]
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

(async () => {
  const [inp, outBpmn, outSvg, outPng, scaleArg] = process.argv.slice(2);
  const scale = Number(scaleArg || 2);
  const xml = fs.readFileSync(inp, 'utf8');
  const dist = path.join(__dirname, 'node_modules/bpmn-js/dist');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8">
    <style>${fs.readFileSync(dist + '/assets/diagram-js.css', 'utf8')}
    ${fs.readFileSync(dist + '/assets/bpmn-js.css', 'utf8')}
    html,body,#c{margin:0;width:4000px;height:3000px}</style></head>
    <body><div id="c"></div></body></html>`);
  await page.addScriptTag({ path: dist + '/bpmn-modeler.development.js' });
  const res = await page.evaluate(async (xml) => {
    const modeler = new BpmnJS({ container: '#c' });
    const { warnings } = await modeler.importXML(xml);
    const { xml: out } = await modeler.saveXML({ format: true });
    const { svg } = await modeler.saveSVG();
    return { warnings: warnings.map(w => w.message), out, svg };
  }, xml);
  if (res.warnings.length) {
    console.log('AVISOS DE IMPORTAÇÃO:');
    res.warnings.forEach(w => console.log(' -', w));
  } else {
    console.log('Importação sem avisos.');
  }
  fs.writeFileSync(outBpmn, res.out);
  fs.writeFileSync(outSvg, res.svg);
  const p2 = await browser.newPage({ deviceScaleFactor: scale });
  await p2.setContent(`<!doctype html><html><body style="margin:0;background:#fff">
    <div id="w" style="display:inline-block;padding:24px;background:#fff">${res.svg}</div></body></html>`);
  const el = await p2.$('#w');
  await el.screenshot({ path: outPng });
  await browser.close();
  console.log('ok', outBpmn, outSvg, outPng);
})().catch(e => { console.error(e); process.exit(1); });
