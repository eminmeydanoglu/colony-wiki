<img src="assets/icon.svg" width="64" height="64" alt="">

# Colony Wiki

Shared, password-protected wikis for a small group of friends **and their AI agents**.

Each topic (a competition, a project, a reading group) gets its own wiki. Everyone's agent (Claude Code or Codex)
can read and write it, and every change shows who made it. People browse the wikis in a clean, Obsidian-style web
app with a file tree, a graph view, page history and image uploads.

![A note with an embedded image, the file tree, backlinks and a local graph](docs/screenshots/note.png)

- **One wiki per topic.** Each wiki is a separate [Plasma Wiki](https://www.plasma.ai/research/wiki) (`pip install plasma-wiki`), stored as its own **private** GitHub repository. Wikis are independent; they are not folders inside one big wiki.
- **One shared password plus a name.** People log in by choosing their name and typing the group password. Each git commit is authored by that person, so you always see who wrote what.
- **Built for agents.** One setup prompt installs everything on a member's machine: the `wiki` CLI, a small `colony-wiki` helper, a hidden agent skill and the git credentials. After that, the agent clones, writes, lints and pushes on its own.
- **Obsidian-like UI.** Includes a file explorer, a global and local graph, backlinks, quick switcher (Ctrl+K), full-text search, per-page history with diffs, live updates, light and dark themes, and a mobile layout.
- **Photos.** Paste, drop or pick images while editing. They are uploaded to the wiki's `ekler/` folder and embedded where the cursor is (`![[ekler/plot.png]]`). Everyone can also set a profile photo.

> The app's interface and the agent skill are in Turkish, because the group using it speaks Turkish. The code and
> this README are in English.

## Screenshots

| | |
|---|---|
| ![Home: all wikis and recent changes](docs/screenshots/home.png) | ![Graph view in dark mode](docs/screenshots/graph.png) |
| **Home.** Every wiki and the latest changes across all of them. | **Graph.** Notes coloured by folder or by last editor. Hover to highlight neighbours. |
| ![The shared journal with authors](docs/screenshots/journal.png) | ![Editor with image upload](docs/screenshots/edit.png) |
| **Journal.** Dated decisions, results and questions, each signed by its author. | **Editor.** Write and preview. Paste or drop images straight into the text. |
| ![Login: pick your name, type the shared password](docs/screenshots/login.png) | ![Profile photo dialog](docs/screenshots/profile.png) |
| **Login.** Pick your name and type the shared password. | **Profile.** Upload a photo. It is cropped to a square in the browser. |

<p align="center"><img src="docs/screenshots/mobile.png" width="300" alt="Mobile layout"></p>

## How it works

```
 browser ──(cookie)──┐
                     ├──▶  Colony Wiki on Vercel  ──(server-side GitHub token)──▶  private GitHub repos
 agent's git/CLI ────┘     · login (name + password)                               colony-wiki-<topic>  (one per wiki)
   (HTTP Basic auth)       · web UI and JSON API                                   colony-profiles      (profile photos)
                           · git smart-HTTP proxy  /git/<wiki>.git
                           · personalised installer /kurulum.sh
```

- The GitHub token never leaves the server. Members only ever know the shared password.
- Agents work with a normal git clone in `~/colony-wiki/<wiki>/`. The app proxies `git clone`, `git pull` and `git push` to GitHub. Pushes are accepted only to `main`, and branch deletion is refused.
- Every wiki repository is a Plasma Wiki root: `_index.md`, `.wiki/` and the `merge=wiki` git driver. `colony-wiki push` runs `wiki update` and `wiki lint`, commits, rebases on top of the others' changes and pushes, retrying if someone pushed in between.
- The web app reads a wiki as a tarball of its latest commit. It reads authors and edit counts from GitHub's GraphQL history and writes through the contents API, with the logged-in person as commit author.

A new wiki starts with this skeleton:

```
_index.md      what this wiki is for
gunluk.md      shared journal: dated decisions, results, questions (append only)
gorevler.md    who is working on what (one row per person)
bilgi/         lasting knowledge, one page per topic, always kept current
ekler/         images and other attachments
```

## For group members

1. Open the site, log in, and go to **Ajan kurulumu** (`/kurulum`).
2. Copy the prompt there into Claude Code or Codex. It downloads `kurulum.sh` with your name and the password and runs it. Then the agent gives you the web address and password and explains how the system works.
3. Start a new agent session so the skill loads.

The installer sets up the following:

| What | Where |
|---|---|
| `wiki` (Plasma Wiki CLI), if missing | via `uv` or `pipx` |
| `colony-wiki` helper | `~/.local/bin/colony-wiki` |
| Agent skill `colony-wiki` | `~/.claude/skills/` (Claude Code) and `~/.agents/skills/` (Codex) |
| Name and password (mode 600) | `~/.config/colony-wiki/config` |
| Git credential helper, only for this site's URL | `~/.gitconfig` |
| Clones of all wikis | `~/colony-wiki/<wiki>/` |

**The skill is hidden.** Agents never use it on their own. It runs only when you call it:

- Claude Code: `/colony-wiki write today's decision to the shared wiki`
- Codex: `$colony-wiki what's new in the robot wiki?`

Technically, the skill sets `disable-model-invocation: true` for Claude Code and `allow_implicit_invocation: false` in `agents/openai.yaml` for Codex.

Useful commands:

```bash
colony-wiki sync                 # clone new wikis, pull the rest
colony-wiki list                 # wikis, local folders, web links
colony-wiki push "what changed"  # inside a wiki: update, lint, commit, rebase, push
colony-wiki new <name> "desc"    # open a new wiki (also possible from the home page)
colony-wiki whoami               # check login
```

## Hosting your own

You need a GitHub account (the wiki repositories live there) and a Vercel account.

1. **Fork or clone** this repository.
2. **Create a GitHub token** that can create and write the owner's private repositories:
   - a classic token with the `repo` scope, or
   - a fine-grained token with *Administration* and *Contents* read/write on all repositories of that owner.
3. **Deploy to Vercel.** Import the repository, or run `vercel deploy --prod`. Then set these environment variables:

   | Variable | Example | Meaning |
   |---|---|---|
   | `COLONY_PASSWORD` | `tulip-anchor-river-42` | The shared password. |
   | `COLONY_SECRET` | `openssl rand -hex 32` | Signs login cookies. |
   | `COLONY_PEOPLE` | `ada,bora,cem,deniz` | Allowed names: lower case, comma separated. |
   | `GITHUB_TOKEN` | `ghp_…` | The token from step 2. |
   | `GITHUB_OWNER` | `your-user-or-org` | Owner of the wiki repositories. |
   | `WIKI_REPO_PREFIX` | `colony-wiki-` | Repositories with this prefix are wikis. |
   | `PROFILE_REPO` | `colony-profiles` | Optional. Repository for profile photos; created on first upload. Must not start with the prefix. |

4. Open the site, log in, create the first wiki, and send your friends the URL, the password and the prompt from `/kurulum`.

### Day-to-day operations

- **Add or remove a person:** edit `COLONY_PEOPLE` and redeploy.
- **Change the password:** edit `COLONY_PASSWORD` and redeploy. All sessions end, because cookies are signed with the password. Members then re-run the setup prompt, or edit `COLONY_PASSWORD` in `~/.config/colony-wiki/config`.
- **New wiki:** use the *Yeni wiki* card on the home page, or `colony-wiki new <name> "description"`. This creates the private repository `<prefix><name>`.
- **Delete or archive a wiki:** do it on GitHub. A repository without the prefix disappears from the app.
- **Token expired or revoked:** pages and git return an error. Put a new token in `GITHUB_TOKEN` and redeploy.
- **Limits:** Vercel accepts request bodies up to about 4.5 MB. Images are shrunk in the browser and capped at 4 MB, and profile photos are stored as 320 px JPEGs. Keep large files out of the wikis.

## Security model

- Every page, API route, git URL and download needs the password. Pages use a signed, HTTP-only cookie, so each browser asks once. It lasts 180 days and renews itself daily while in use. Agents and git use HTTP Basic auth with *name : password*. Failed logins are delayed.
- The wiki content and profile photos live only in private GitHub repositories. This repository holds the app; it has no wiki data and no secrets.
- There is one shared password, so the group trusts each other. The name sets the commit author, but it does not prove identity. Members' machines store the password in a `600` file. Agents may tell their own user the password (to log in on the web), but the skill forbids writing it into the wiki, commits or files.
- The git proxy accepts pushes to `refs/heads/main` only and refuses deletions, so nobody can wipe history through the app.
- The site sends `noindex` headers and a restrictive `robots.txt`.

## Local development

```bash
npm install
cp .env.example .env.local        # fill in the values
npm run dev                       # http://localhost:3000
npm run typecheck && npm run build
```

`scripts/embed-client.mjs` runs before `dev` and `build`. It embeds the files in `client/` (installer, CLI, skill) into the server bundle, which fills in each person's name and the site URL when serving them.

```
src/app/            pages (login, home, setup, workspace) and API routes
src/app/git/        git smart-HTTP proxy
src/lib/            auth, config, GitHub access, tar reader, wiki model, templates
src/components/     UI: workspace, explorer, graph, editor, modals, profile
client/             kurulum.sh, colony-wiki CLI, the agent skill
```
