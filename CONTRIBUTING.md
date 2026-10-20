# Contributing to Sheaf

Bug reports, fixes and improvements to the [Writing Guide](docs/format-guide.txt) are all welcome. If you're planning a change to how Sheaf stores files, open an issue first so we can discuss what happens to existing libraries.

<br>

## Reporting a bug

Give the issue a title that describes what went wrong. For example, **Renaming a page leaves the old filename in the sidebar** tells us where to start.

Include the steps to reproduce the problem, what you expected and what you saw. Mention your operating system, browser and whether you ran Sheaf locally or with Docker.

If a particular page triggers the bug, include the smallest Markdown example that reproduces it. For a storage issue, show the folder layout before and after the change. Replace private notes, hostnames and credentials with sample values.

<br>

## Local development

<details open>
<summary><strong>Start the site and API</strong></summary>

Use Node.js 24 and npm. From the project root, install the dependencies.

```sh
npm install
```

Create a [local .env file](README.md#set-up-the-admin-account) with a development username and password. By default, Sheaf edits files in `data/`. If that folder contains your own notes, use the sample library setup below before starting the server.

```sh
npm run dev
```

Open [localhost:8080](http://localhost:8080). One process serves the frontend and API. If Docker is already using port 8080, stop that instance or set `PORT` to another port in your terminal.

</details>

<details>
<summary><strong>Work with a temporary library</strong></summary>

Use a separate folder for sample pages and settings when testing uploads, edits, renames or deletion. Run one of these examples in a fresh terminal from the project root.

**macOS or Linux**

```sh
sample=$(mktemp -d)
export SHEAF_DATA_DIR="$sample/notes"
export SHEAF_CONFIG_DIR="$sample/settings"
npm run dev
```

**PowerShell**

```powershell
$sample = Join-Path ([System.IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
$env:SHEAF_DATA_DIR = Join-Path $sample 'notes'
$env:SHEAF_CONFIG_DIR = Join-Path $sample 'settings'
npm run dev
```

Sheaf creates the notes folder when it starts. Open **Settings** to confirm the path before making changes. Close the terminal when you're done to clear the environment variables for that session.

</details>

<br>

## Finding your way around

| If you're working on | Start here |
| --- | --- |
| Page routes, layout and styles | [web/app](web/app) |
| Reader, editor, uploads and settings | [web/components](web/components) |
| Browser requests and server-rendered pages | [client-api.ts](web/lib/client-api.ts) and [server-api.ts](web/lib/server-api.ts) |
| HTTP routes and request handling | [server/src/app.ts](server/src/app.ts) |
| Files, folder permissions and trash | [server/src/storage](server/src/storage) |
| Markdown, code blocks and images | [server/src/markdown](server/src/markdown) |
| Search and indexing | [server/src/search](server/src/search) |
| Automated tests | [server/test](server/test) |

For example, to trace a page save, start with [the editor](web/components/editor.tsx). Follow `savePage` in the browser API client to the page route in `app.ts`, then look at [pages.ts](server/src/storage/pages.ts) for the write to disk.

<br>

## Checking your changes

<details open>
<summary><strong>Run the tests and production build</strong></summary>

While working on a fix, run the relevant test file. For example, to check page edits, run

```sh
npm test -- server/test/edit-page.test.ts
```

Before opening a pull request, stop the development server and run the full suite and build.

```sh
npm test
npm run build
```

Run `npm start` to try the production build. It uses the same library settings as the development server in that terminal.

</details>

Keep tests small. Give each one a name that describes the behavior, create only the files it needs and check the result a user would notice. For a rename bug, check that the new file contains the edited text and the old filename is gone.

Choose the manual checks that fit your change.

- For **editor and storage changes**, save a sample page, reload it and inspect the Markdown file. Try a duplicate title and confirm the original stays intact until you choose what to do.
- For **reader and navigation changes**, try a narrow window, light and dark themes, and keyboard navigation. Check that a search result opens the right heading.
- For **Markdown changes**, compare the live preview with the saved page. Update the [Writing Guide](docs/format-guide.txt) if the syntax changes.
- For **Docker and permission changes**, follow the [installation instructions](README.md#installation). Check that a saved page survives a container restart and that a read-only library hides editing controls.

<br>

## Opening a pull request

Keep the change focused. Describe the problem, explain the fix and list what you tested. For visual changes, include before and after screenshots using sample notes.

Call out any steps users need to take when upgrading, especially changes to file paths, permissions or Docker volumes. Leave personal notes, local settings, credentials and generated build files out of the pull request.
