const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.goto('file:///home/user/zerokit/dist-single/index.html');
  await p.getByLabel('Username').fill('mike');
  await p.getByLabel('Password', { exact: true }).fill('SigP365');
  await p.getByRole('button', { name: 'Sign in' }).click();
  await p.getByLabel('Current password').fill('SigP365');
  await p.getByLabel(/^New password/).fill('MikePass123');
  await p.getByLabel('Repeat new password').fill('MikePass123');
  await p.getByRole('button', { name: 'Save password' }).click();
  await p.getByRole('button', { name: 'I understand' }).waitFor();
  await p.waitForTimeout(500);
  await p.screenshot({ path: process.argv[2] + '/dbg.png' });
  await b.close();
})();
