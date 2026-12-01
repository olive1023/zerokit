const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.goto('file:///home/user/zerokit/dist-single/index.html');
  await p.getByLabel('Username').fill('greg');
  await p.getByLabel('Password', { exact: true }).fill('SigP365');
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.getByLabel('Current password').fill('SigP365');
  await p.getByLabel(/^New password/).fill('GregPass123');
  await p.getByLabel('Repeat new password').fill('GregPass123');
  await p.getByRole('button', { name: 'Save password' }).click();
  await p.getByRole('button', { name: 'I understand' }).waitFor();
  const r = await p.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = [];
    document.querySelectorAll('body *').forEach((el) => { const b = el.getBoundingClientRect(); if (b.right > vw + 1 && b.width > 0) out.push([el.tagName, el.className.toString().slice(0, 60), Math.round(b.right), Math.round(b.width)]); });
    return { vw, sw: document.documentElement.scrollWidth, out: out.slice(0, 15) };
  });
  console.log(JSON.stringify(r, null, 1));
  await b.close();
})();
