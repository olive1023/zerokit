const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  await p.goto('http://localhost:4173/');
  await p.getByLabel('Username').waitFor();
  await p.evaluate(async () => { await navigator.serviceWorker.ready; });
  await p.reload(); // let SW take control
  await p.waitForTimeout(1000);
  const controlled = await p.evaluate(() => !!navigator.serviceWorker.controller);
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForTimeout(1000);
  const txt = await p.locator('body').innerText();
  console.log(JSON.stringify({ controlled, txt: txt.slice(0, 200) }));
  await b.close();
})();
