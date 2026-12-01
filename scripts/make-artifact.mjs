// Turns dist-single/index.html into page content for a claude.ai artifact (no html/head/body wrapper).
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync('dist-single/index.html', 'utf8');
const headEnd = html.lastIndexOf('</head>');
const head = html.slice(html.indexOf('<head>') + 6, headEnd);
const bodyStart = html.indexOf('>', html.indexOf('<body', headEnd)) + 1;
const body = html.slice(bodyStart, html.lastIndexOf('</body>'));
const sStart = head.indexOf('<script type="module"');
const sEnd = head.lastIndexOf('</script>') + 9;
const scripts = head.slice(sStart, sEnd);
const stStart = head.indexOf('<style', sEnd);
const styles = head.slice(stStart, head.lastIndexOf('</style>') + 8);
if (sStart < 0 || stStart < 0) throw new Error('unexpected build layout');
const svgIcon = readFileSync('public/icon.svg', 'utf8');
const page = `<title>ZeroKit</title>
<meta name="theme-color" content="#0b0d10">
<link rel="icon" href="data:image/svg+xml;base64,${Buffer.from(svgIcon).toString('base64')}">
<style>:root{color-scheme:dark;background:#0b0d10}body{background:#0b0d10;color:#e6ebf0}</style>
${styles}
${body}
${scripts}
`;
writeFileSync(process.argv[2] ?? 'dist-single/artifact.html', page);
console.log('wrote', page.length, 'bytes');
