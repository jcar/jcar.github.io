# Basecamp

The front door to everything I publish: **https://jcar.github.io**. The kids' apps are big picture cards at the top. Everything else is below.

This is the ops guide: how the site works, how I organize projects, and what to do when something needs changing or breaks.

## How it fits together

I keep each project in its own repo with GitHub Pages turned on, so each one lives at `https://jcar.github.io/<repo-name>/`. This repo is the launcher page that lists all of them.

```
my project repos (Pages on)
        │  nightly Action reads the GitHub API
        ▼
scripts/build-projects.mjs ──► projects.json ──► index.html (the page)
                                     ▲
                    launcher.config.json (names, icons, groups, exclusions)
```

- **Nothing here is edited by hand to add a project.** The Action finds every repo of mine that has Pages turned on (or an address under `domains`) and writes `projects.json`. The page reads that file.
- **Two repos, two jobs.** `jcar/jcar.github.io` (this one) is the website. `jcar/jcar` is the README shown on my GitHub profile page. They're unrelated, so editing one never affects the other.

## Files

| File | What it does | Edit it? |
|---|---|---|
| `index.html` | The page itself | Rarely |
| `launcher.config.json` | Display names, icons, groups, exclusions | Yes, this is the control panel |
| `icons/` | App icons shown on the cards (256px WebP or SVG) | When an app's icon changes |
| `play.html` | Runs an app inside Basecamp, with a home tab (Home Screen version only) | Rarely |
| `store.css`, `catalog.js`, `sw.js` | Look, app list, offline support | Rarely |
| `backup.js` | Backs up and restores progress | When an app that saves progress is added |
| `art/` | Picture cards for the top apps (960×600 WebP) | When adding a top app |
| `store/` | Forwards the old `/store/` address here | No |
| `projects.json` | Generated list of projects | No, the Action overwrites it |
| `scripts/build-projects.mjs` | Builds `projects.json` from the GitHub API | Rarely |
| `.github/workflows/build-launcher.yml` | Runs the script nightly and on demand | Rarely |

## Adding a new project

1. In the project's repo, turn on Pages: **Settings → Pages → Deploy from a branch** → pick the branch and folder.
2. On the repo's main page, click the gear next to **About** and fill in:
   - **Description**, which becomes the text on the launcher card.
   - **Topics**: add `tool` or `game` so it lands in the right group.
   - **Website**, only if it uses a custom domain (see below).
3. Wait for the nightly refresh, or update the list now (see [Refreshing the list](#refreshing-the-list)).

From the terminal, steps 2 and 3 are:

```sh
gh repo edit jcar/<repo> --description "One line about it" --add-topic game
gh workflow run build-launcher.yml -R jcar/jcar.github.io
```

## How I organize things

**Topics decide the grouping.** Each repo's topics come from its About settings.

| Topic | Effect |
|---|---|
| `tool` | Shows under **Tools** |
| `game` | Shows under **Games** |
| `launcher-hide` | Left off the launcher entirely (the repo and its site still exist) |
| *(no group topic)* | Shows under **Everything else** |

- Groups appear in the order listed under `categories` in `launcher.config.json`. A project with both `tool` and `game` goes in whichever group comes first.
- Search also matches topics, so others (like `chess` or `kids`) are useful even without a group of their own.
- To add a group, add an entry to `categories`, e.g. `{ "topic": "data", "label": "Data & Viz" }`, then tag repos with `data`.

**Every repo should have a description and a group topic.** If a card looks blank or lands in "Everything else," that's what's missing.

**Use `launcher-hide` for anything that shouldn't be one click from my front page:** experiments, demos, and anything built on someone else's data. Hiding only removes the link from here. A public repo with Pages on is still public, so to take a site down, turn off Pages in that repo.

### `launcher.config.json` reference

```json
{
  "title": "Basecamp",
  "categories": [
    { "topic": "tool", "label": "Tools" },
    { "topic": "game", "label": "Games" }
  ],
  "otherLabel": "Everything else",
  "exclude": [],
  "includeForks": false,
  "includeArchived": false,
  "domains": {},
  "titles": {},
  "icons": {}
}
```

| Key | What it does | Takes effect |
|---|---|---|
| `title` | Page heading, if `store.title` isn't set | As soon as Pages redeploys (about 1 min) |
| `categories` | Groups and their order | As soon as Pages redeploys |
| `otherLabel` | Name of the catch-all group | As soon as Pages redeploys |
| `titles` | Display names, e.g. `"muthur-terminal": "MU-TH-UR 6000"`. Otherwise the repo name is title-cased. | After the list rebuilds |
| `icons` | Per repo: an image in this repo's `icons/` folder (`"black-bass": "icons/black-bass.webp"`) or an emoji (`"pwf-analysis": "🐟"`). Otherwise it gets a generated monogram tile. | After the list rebuilds |
| `domains` | Address per repo, for apps not on GitHub Pages or to override one | After the list rebuilds |
| `exclude` | Repo names to leave off (same as `launcher-hide`, but kept here) | After the list rebuilds |
| `store` | The page's name, and the top apps with their titles, blurbs and art | As soon as Pages redeploys |
| `includeForks` / `includeArchived` | Show forked or archived repos | After the list rebuilds |

Pushing a change to `launcher.config.json` rebuilds the list automatically, so in practice every change shows up within a couple of minutes.

**Icons.** Images are copied into `icons/` instead of linked from each app's site, so they load fast and don't break when an app moves its files. Use the app's own icon, usually the 512px one in its web manifest. Save it as a 256px WebP named after the repo, and point `icons` at it. If an app changes its icon, the launcher keeps the old copy until it's replaced here.

**Custom domains.** People should always land on an app's own domain, so Basecamp links to it.
- **Hosted on GitHub Pages:** nothing to do. The script reads the custom domain from the repo's Pages settings (that's how `chess-trainer` links to chesshall.app and `pass-the-acorn` to passtheacorn.com).
- **Hosted anywhere else, such as Vercel:** add it to `domains`, e.g. `"lootloop": "smashgrab.app"`. That also puts it on the launcher, since only Pages sites are found automatically.
- A `domains` entry always wins, so it can also correct an address that comes through wrong.

## The top apps

**Giving an app a picture card.** Two ways, and either is enough:
- Add it under `store.apps` in `launcher.config.json`. Apps appear in the order written there.
- Tag its repo `store`. It appears after the listed apps once the list rebuilds, using its launcher title and icon.

For the picture, save a 960×600 WebP as `art/<repo-name>.webp` and set `art` to that path.

**How the page works**
- In a browser, every app opens at its own address in a new tab.
- From an iPad Home Screen there's no back button, so apps on `jcar.github.io` play inside `play.html`, which adds a small home tab on the left edge. Apps with their own domain open on their own site.
- On an iPad in Safari, the top apps on `jcar.github.io` play full screen over the page, with the same home tab. Swiping down leaves full screen; the home tab's "Keep playing" goes back to it. Computers and phones still open a new tab.
- "New" shows for 21 days after a project first appears in `projects.json` (`addedAt`), until it's opened. "Updated" shows when the repo was pushed to since that device last opened the app.
- The Home Screen version opens offline. `sw.js` covers `index.html` and `play.html` only, never `/`, so it can't take charge of the apps. Don't widen it.
- On an iPad, the Home Screen version keeps its own saves. They're separate from Safari's and from any game pinned by itself.

**Backing up progress.** "Grown-ups: back up progress" at the bottom of the page saves everything the `jcar.github.io` apps keep on that device to one file: localStorage, plus IndexedDB for Godot games. Restoring replaces only the apps in the file, all or nothing, and can be undone once. Files can include player names, so don't commit one. When adding an app that saves progress, add its key prefix to `OWNERS` in `backup.js` so it's named in the list and replaced cleanly. Apps on their own domain can't be included.

**Shared address, shared storage.** Every app on `jcar.github.io` shares one browser storage. An app's service worker must delete only caches that start with its own name, and its save keys need its own prefix.

## Refreshing the list

The list rebuilds:

- **Nightly** at 06:17 UTC.
- **When I push** a change to `launcher.config.json` or `scripts/`.
- **On demand:** Actions tab → **Build launcher** → **Run workflow**, or `gh workflow run build-launcher.yml -R jcar/jcar.github.io`.

Each rebuild commits a fresh `projects.json`, and GitHub Pages redeploys the site about a minute later. To watch it happen:

```sh
gh run list -R jcar/jcar.github.io --limit 4
```

You should see **Build launcher** and then **pages-build-deployment**, both green.

To preview a rebuild locally without waiting for the Action (needs Node 20+ and `gh` logged in):

```sh
OWNER=jcar GITHUB_TOKEN=$(gh auth token) node scripts/build-projects.mjs
```

## Settings this depends on

These are set once and should stay as they are:

- **Pages** (Settings → Pages): deploy from branch `main`, folder `/ (root)`.
- **Workflow permissions** (Settings → Actions → General): **Read and write**, so the Action can commit `projects.json`.

## Troubleshooting

**A project isn't showing up.** Check, in order:
1. Pages is turned on in that repo (`has_pages` is what the script looks for), or the repo is listed under `domains`.
2. If the repo is private, the launcher's GitHub App or token can see it (see [Private repos](#private-repos)).
3. It isn't tagged `launcher-hide`, listed in `exclude`, a fork, or archived.
4. The list has rebuilt since the change. Run the workflow manually.

**Build launcher failed with `! [rejected] main -> main (fetch first)`.** Two runs overlapped: usually a push started one and I started another by hand. Harmless. The list from the other run is already live. Run the workflow once more to confirm it's green.

**Build launcher failed on the push step with a permissions error.** Workflow permissions got reset to read-only. Set them back to read and write (see above), or run:
```sh
gh api -X PUT repos/jcar/jcar.github.io/actions/permissions/workflow -f default_workflow_permissions=write
```

**The nightly run stopped happening.** GitHub disables scheduled workflows in repos with no activity for 60 days. Actions tab → Build launcher → **Enable workflow**.

**The page loads but looks stale.** Check `generatedAt` in `projects.json`. If it's old, run the workflow. If it's recent, hard-refresh the browser.

## Private repos

My project repos are private, but their Pages sites are public. That takes **GitHub Pro**: on the free plan, making a repo private takes its site down.

The default Actions token only sees public repos. To see the private ones, the workflow uses a token from a **GitHub App** I own. The App gives each run a fresh one-hour token, so nothing expires and there's nothing to renew.

| Setting | Where | Holds |
|---|---|---|
| `LAUNCHER_APP_CLIENT_ID` | Actions **variable** | The App's Client ID (not secret) |
| `LAUNCHER_APP_KEY` | Actions **secret** | The App's private key (`.pem`) |
| `LAUNCHER_TOKEN` | Actions **secret** | Fallback personal token, used only if `LAUNCHER_APP_CLIENT_ID` isn't set |

**Setting up the App (one time):**

1. Go to github.com/settings/apps/new.
   - **Name:** anything unique, e.g. `jcar-launchpad`. **Homepage URL:** `https://jcar.github.io`.
   - **Webhook:** uncheck **Active**.
   - **Repository permissions:** Pages: Read-only (Metadata: Read-only is added automatically).
   - **Where can this be installed:** Only on this account.
2. After creating it, note the **Client ID** at the top of the page (it starts with `Iv`), then click **Generate a private key**. A `.pem` file downloads.
3. Click **Install App** in the sidebar → install on `jcar` → **All repositories**. New repos are covered automatically.
4. Save both settings. Reading the key from the file works with or without `!`:
   ```sh
   gh variable set LAUNCHER_APP_CLIENT_ID -R jcar/jcar.github.io -b <client-id>
   gh secret set LAUNCHER_APP_KEY -R jcar/jcar.github.io < ~/Downloads/<app-name>.*.private-key.pem
   ```
5. Run Build launcher and check the log shows `Found N sites out of M repos` with M counting private repos. Then delete the `.pem` file and the old personal token (github.com/settings/personal-access-tokens) and remove the `LAUNCHER_TOKEN` secret.

**If the App stops working** (key deleted, App uninstalled), Build launcher fails or private projects drop off the list. The site stays up either way. To fix it, generate a new private key and save it over `LAUNCHER_APP_KEY`, or reinstall the App.

**Using a personal token instead:** create a fine-grained token (All repositories; Pages: Read-only) and save it as `LAUNCHER_TOKEN`. Run `gh secret set` in a regular terminal, because `!` in Claude Code can't answer the paste prompt and saves an empty secret. These tokens expire, and when one does, Build launcher fails with a 401.

The launcher page is public, so anything it lists (names, descriptions) is visible to anyone with the URL.

To make a project private: `gh api -X PATCH repos/jcar/<repo> -f visibility=private`. Stars and watchers are erased. Its Pages builds then count against the account's Actions minutes.

## Using the page

Type `/` to search, Enter opens the top match, Esc clears. The last app opened shows at the top, stored on that device only. On an iPad or phone, use Share → Add to Home Screen.
