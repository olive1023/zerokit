# ZeroKit

Offline bore-sighting, laser alignment, ballistics/DOPE and shot-group zeroing for any firearm, optic and laser.
React + TypeScript + Tailwind + recharts + jsPDF + Dexie (IndexedDB). No backend.

## Run
    npm install
    npm run dev          # local dev server
    npm test             # 37 unit tests (math, auth, data, layout)
    npm run build        # installable offline PWA in dist/ (needs HTTPS hosting)
    npm run build:single # one self-contained HTML file in dist-single/

## Deploy the PWA
Upload `dist/` to any static HTTPS host (Netlify drop, Cloudflare Pages, GitHub Pages).
Open it once online, then "Add to Home Screen"; it then works with no signal.

## Login
Local to each device. Seed users: greg (admin) and mike, starter password SigP365, must be changed at first sign-in.
Passwords are PBKDF2-SHA-256 hashes (scripts/hash-password.mjs). This separates users; it is not strong security.

## Printing
Print targets at Actual size / 100%, then measure both 4.00 in bars and enter them in "Verify print scale".

## Math notes
- All lengths stored in inches. True MOA (1.0472 in at 100 yd), MIL = 1 mrad.
- Point-mass G1 solver, RK4 at 0.1 ms, ICAO standard air (0.076474 lb/ft^3, 1116.45 ft/s).
- Sight geometry in the bore frame: every optic and convergent laser passes through the bullet at the zero distance.
- Analyzer: 4-point homography from the printed fiducials A-D, corrected by the measured print scale.

## Known limits
- Data lives in one browser; export JSON backups (Profiles tab).
- Auto hole detection is not built; holes are tapped by hand with a loupe.

## Hosting
Pushing to `main` runs `.github/workflows/deploy.yml`: tests, `npm run build`, then publishes `dist/` to GitHub Pages
(Settings → Pages → Source: GitHub Actions). The site is served over HTTPS, so it installs as an app and works offline.
