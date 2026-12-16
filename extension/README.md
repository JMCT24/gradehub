# Grade Bridge (Chrome extension)

Reads the grades and assignments already shown on your Aspen pages and sends them to your own dashboard at `127.0.0.1`. Nothing leaves your computer.

## Install (once)
1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. **Load unpacked** and choose this `extension` folder
4. For Incognito: **Details** on Grade Bridge, then **Allow in Incognito**

## Use
1. Start the dashboard: `node server.js` (in the project folder)
2. Open Aspen, **Academics → Classes**. A purple pill shows what the extension is doing.
3. Grades are sent right away. Assignments for every class are collected in the background (about once every 15 minutes, or click the extension icon, then **Sync assignments**).
4. Keep the Classes tab open. Grades refresh every 5 minutes.

Set **Grade Term** to the current quarter once on any Assignments page and leave **Category** on **All**.

## Updating
Replace the files, then click the reload arrow on Grade Bridge at `chrome://extensions`.

## Guards
- Won't send while a past year or term is selected.
- The dashboard locks to the first student it sees, so switching children on a parent account can't mix grades.
- Only talks to `http://127.0.0.1`. Only runs on the Aspen address in `manifest.json`.

## Other schools
Change the address in `manifest.json` under `content_scripts.matches`, then reload the extension.
