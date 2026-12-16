# GradeHub

A private, live grades dashboard for **Aspen (Follett) student portals**. It shows your current-quarter grades, assignments, a what-if calculator, a GPA estimate, your schedule and a feed of grade changes, all on your own computer.

Nothing is uploaded anywhere. The dashboard only listens on `127.0.0.1`, so only your computer can open it.

> **Unofficial.** Not affiliated with Follett, Aspen or any school district. Built and tested against Darien Public Schools' Aspen. Other districts may need small changes (see [Using a different school](#using-a-different-school)).

## What you get

- Class grades with letter, trend line and ▲/▼ changes since the last sync
- Assignment lists for every class, collected automatically
- What-if calculator ("if I score 85 on the next quiz…", "what do I need to reach 90%?")
- GPA estimate (unweighted and weighted) and a schedule card
- Letter grades worked out from a grading scale when Aspen leaves them blank
- CSV export, light and dark themes, optional browser notifications

## Download

Go to the [**latest release**](https://github.com/JMCT24/gradehub/releases/latest) and download:

| File | What it is |
|---|---|
| `gradehub-vX.Y.Z.zip` | The dashboard app and the extension (everything) |
| `grade-bridge-extension-vX.Y.Z.zip` | Just the Chrome extension, if you only need to update it |

Or clone it:

```bash
git clone https://github.com/JMCT24/gradehub.git
cd gradehub
```

## Quick start (Mac or Windows)

You need **Node.js 18.14 or newer** (check with `node -v`; get it from [nodejs.org](https://nodejs.org)) and **Google Chrome**.

**1. Start the dashboard**

```bash
cd gradehub        # the unzipped or cloned folder
npm install        # first time only
node server.js
```

Leave that window open. The dashboard is at <http://127.0.0.1:3000>.

Try it with fake data first: `MOCK=1 node server.js`

**2. Install the Chrome extension (once)**

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and choose the `extension` folder
4. Optional: for Incognito, open the extension's **Details** and turn on **Allow in Incognito**

**3. Connect**

1. Sign in to Aspen and open **Academics → Classes**. A small purple pill appears on the page.
2. Within a few seconds your grades show up on the dashboard. Assignments for each class follow in the background.
3. Keep that Aspen tab open. The extension re-reads it every 5 minutes (assignments every 15).

For assignment lists that match your quarter grade, set **Grade Term** to the current quarter once on any Assignments page and leave **Category** on **All**.

## Updating

1. Replace the files with the new version.
2. Go to `chrome://extensions` and click the reload arrow on Grade Bridge.
3. Stop the server (`Ctrl+C`) and run `node server.js` again.
4. Reload the Aspen Classes page.

Your saved history lives in `data/store.json` and is kept between updates.

## How it works

```
Aspen page ──> Chrome extension ──> http://127.0.0.1:3000 ──> your dashboard
(you're signed in)  (reads what's on screen)  (local server)     (browser tab)
```

The extension reads the tables that are already on your Aspen pages and sends them to the local server. It never sees your password. To collect assignments it replays the same "click this class" request your browser would make, using your existing session.

## Privacy and security

- The server binds to `127.0.0.1` only. Don't expose it to Wi-Fi or the internet.
- It checks the `Host` header (blocks DNS-rebinding), limits request size, and only the write endpoint allows cross-origin requests.
- No analytics, no third-party services, no push notification relays.
- The dashboard locks to the first student it sees, so switching children on a parent account can't mix grades. To change student, delete `data/store.json` and restart.
- **Never commit** `data/` or `.env` (both are in `.gitignore`), and don't post screenshots of real grades.
- Use only your own account, or a parent's with their permission. Check your school's acceptable-use rules.

## Configuration

| Setting | Where | Default |
|---|---|---|
| Port | `PORT` environment variable | `3000` |
| Student lock | `STUDENT` environment variable | first student seen |
| GPA bonus for 400-level classes | Dashboard → GPA settings | `+0.5` |
| Classes that count toward GPA | Dashboard → GPA settings | all graded classes |

The grading scale is in `public/app.js` (`letterFor`): A 93–100, A- 90–92, B+ 87–89, B 83–86, B- 80–82, C+ 77–79, C 73–76, C- 70–72, D+ 67–69, D 63–66, D- 60–62, F 59 and below. Percentages round to the nearest whole number first, so 89.5 is an A-. Classes named "Advisory…" with no grade show **S**.

## Using a different school

GradeHub reads Aspen's classic Classes and Assignments pages. To try another district:

1. In `extension/manifest.json`, change `https://aspen.darienps.org/aspen/*` to your school's Aspen address.
2. Reload the extension.
3. Open your Classes page. If the pill says it couldn't find the class table, your column names differ; look at `parse()` in `extension/content.js`.

Expect to adjust the grading scale and the "400-level" weighting too.

## Troubleshooting

| Problem | Fix |
|---|---|
| `command not found: node` | Install Node.js from nodejs.org, then open a new terminal |
| `Cannot find module` | Run `npm install` in the project folder |
| The pill says it can't reach the dashboard | Start `node server.js` and check the port in the extension popup |
| Pill says "other student" or the dashboard won't update | Delete `data/store.json`, restart the server |
| What-if says "estimate only" | Set Grade Term to the current quarter on an Assignments page, then **Sync assignments** in the extension popup |
| A class's what-if is off | Teachers who weight categories differently make points-based math inexact. Aspen's own grade stays correct |
| Pill says "session expired" | Reload Aspen and sign in again |
| Port already in use | Close the other copy, or run with `PORT=3001 node server.js` and set the same port in the extension popup |

## Optional: direct login

`aspen-client.js` can sign in with a username and password (no extension). It works only with non-SSO accounts and **did not work with Darien's login page**, so treat it as experimental. The extension is the supported route.

```bash
cp .env.example .env     # fill in your own values
node --env-file=.env probe.js
```

## Project layout

```
server.js            local server, storage, API
public/              the dashboard (index.html, app.js, style.css)
extension/           Chrome extension (Manifest V3)
bridge.template.js   no-install console snippet (fallback)
aspen-client.js      experimental direct-login client
mock.js              fake data for demo mode
```

## License

MIT. See [LICENSE](LICENSE).
