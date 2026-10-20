<h1 align="center">
  <img src="docs/images/wordmark.svg" width="175" alt="Sheaf">
</h1>

<p align="center"><em>Read, write and search your Markdown notes on your own server.</em></p>

<p align="center">
  <a href="#installation"><img src="https://img.shields.io/badge/Install-Docker_Compose-39805B?style=flat-square&amp;logo=docker&amp;logoColor=white" alt="Install with Docker Compose"></a>
  <a href="docs/format-guide.txt"><img src="https://img.shields.io/badge/Guide-Markdown-286B48?style=flat-square&amp;logo=markdown&amp;logoColor=white" alt="Writing Guide"></a>
  <a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/Contribute-Local_setup-386BED?style=flat-square" alt="Contributing to Sheaf"></a>
</p>

<p align="center">
  <img src="docs/images/sheaf-overview.png" width="1200" alt="Sheaf showing a Linux guide with the library on the left and the page's table of contents on the right">
</p>

## About Sheaf

Point Sheaf at a folder of Markdown files. Your folders appear in the sidebar, and each `.md` file opens as a page. Edit a file in your usual text editor and refresh the page, or write in Sheaf with a live preview. Both ways, your changes end up in the same file.

Press **Ctrl + K** or **Cmd + K** to search titles, headings, paragraphs and code blocks. If you remember a command but forgot where you saved it, search for part of the command and open the matching section.

<br>

## Built with

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-171717?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Node.js](https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-20232A?style=for-the-badge&logo=fastify&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-187DC5?style=for-the-badge&logo=docker&logoColor=white)

Sheaf uses Markdown-it to render pages, Shiki to highlight code and MiniSearch to index your notes. The files on disk are the library, so there's no database to set up.

<br>

## Installation

Choose one method. All use [localhost:8080](http://localhost:8080) by default.

Sheaf has one admin account. Set the username and password before starting the server. There is no signup or password reset page.

### Set up the admin account

**In Compose or Portainer**, edit the existing `environment` block under `services.sheaf`. Pick a username and put a long, unique password between the empty quotes. Sheaf refuses to start if either value is blank.

```yaml
    environment:
      SHEAF_ADMIN_USERNAME: "admin"
      SHEAF_ADMIN_PASSWORD: ""
```

<details>
<summary><strong>Use a private .env file instead</strong></summary>

Create `.env` beside the Compose file or in the project root for a local Node.js installation. Fill in the password and keep the file private.

```dotenv
SHEAF_ADMIN_USERNAME=admin
SHEAF_ADMIN_PASSWORD=''
```

For Docker, replace the entire `environment` block above with the following lines. Leaving the blank password in `environment` would override the file.

```yaml
    env_file:
      - .env
```

When running locally, Sheaf reads `.env` at startup. Keep credentials out of version control and shared copies of your Compose file.

</details>

**Network access.** Both Compose files publish port 8080 on all interfaces. For this computer only, use `"127.0.0.1:8080:8080"`. For remote access, use HTTPS through a reverse proxy and set `SHEAF_SECURE_COOKIE` to `true` so the browser only sends the cookie over HTTPS.

### Start Sheaf

<details>
<summary><strong>Docker Compose with the Docker Hub image</strong></summary>

`luciuzed/sheaf:latest` is published on Docker Hub, you only need Docker with Compose and [compose.yml](compose.yml). Save that file in a folder called `sheaf` and open a terminal there.

```sh
docker compose -f compose.yml up -d --wait
```

Docker downloads the image on first use. Open [Sheaf](http://localhost:8080). To stop the service, run `docker compose -f compose.yml stop`.

</details>

<details>
<summary><strong>Docker Compose from source</strong></summary>

Download the full project and open a terminal in the project root. Use [docker-compose.yml](docker-compose.yml) to build the image from the local [Dockerfile](Dockerfile).

```sh
docker compose -f docker-compose.yml up -d --build --wait
```

The first build can take a few minutes. Open [Sheaf](http://localhost:8080). To stop the service, run `docker compose -f docker-compose.yml stop`.

</details>

<details>
<summary><strong>Run locally for development</strong></summary>

Use Node.js 24 and npm. From the project root, run

```sh
npm install
npm run dev
```

Open [Sheaf](http://localhost:8080). The development server creates `data/` on first use and serves both the site and the API.

</details>

<details>
<summary><strong>Build and run locally for production</strong></summary>

Stop the development server first. With Node.js 24 and npm installed, run

```sh
npm ci
npm run build
npm start
```

Open [Sheaf](http://localhost:8080). You can check that the server can open your library at [the health endpoint](http://localhost:8080/api/health).

</details>

<br>

## Signing in

Open Sheaf and enter your admin credentials. **Stay signed in for 7 days** is checked by default. Clear it for a browser session that expires after 12 hours at the latest. Use **Settings** and choose **Sign out** to end the current session immediately.

Sheaf stores session records in the settings folder. If you mount your own folders, the container's `node` user needs write access to `/config` even when the Markdown library is read-only.

To change a forgotten password, edit the credentials and recreate the container with the same Compose command you used to start it. In Portainer, update the stack. For a local installation, restart Sheaf. Changing either credential invalidates previous sessions.

<br>

## Your first page

1. Choose **New section** and name it **Linux**.
2. Open **Linux**, choose **New page**, enter **Setting up SSH** and select **Continue**.
3. Write a few lines and select **Save page**. With the default local setup, the file is now at `data/linux/setting-up-ssh.md`.

Already have a page? Choose **Upload Markdown**, select the destination and add the Markdown file along with its images. Select **Check files** to review titles and resolve duplicate names before choosing **Save upload**.

The [Writing Guide](docs/format-guide.txt) includes examples of tables, callouts, checklists and code blocks. Open **Writing Guide** in the sidebar to see them rendered.

<br>

## Use an existing folder

Changing the Markdown folder in **Settings** switches the library for everyone on that server. The files stay where they are. Your theme and accent color stay in your browser.

<details>
<summary><strong>Share a folder with Docker</strong></summary>

Both Docker setups start with a separate library in the `sheaf-data` volume. To share existing notes, edit [compose.yml](compose.yml) for Docker Hub or [docker-compose.yml](docker-compose.yml) for a source build. Add the last line below to the service volumes, replacing `/srv/notes` with the path on your computer.

```yaml
    volumes:
      - sheaf-data:/data
      - sheaf-config:/config
      - /srv/notes:/notes:ro
```

Repeat the start command from your [installation method](#installation) to apply the change. Open **Settings**, find **Markdown folder**, choose **Browse**, select `/notes` and click **Change folder**.

The `:ro` suffix gives Sheaf read-only access to the original files. To edit them in Sheaf, remove `:ro`, give the container's `node` user write access to the folder and repeat the start command.

</details>

<details>
<summary><strong>Choose a folder when running locally</strong></summary>

Set `SHEAF_DATA_DIR` before starting the server. For example, on macOS or Linux you can run

```sh
SHEAF_DATA_DIR="$HOME/notes" npm run dev
```

In PowerShell, run

```powershell
$env:SHEAF_DATA_DIR = "$HOME\notes"
npm run dev
```

You can then choose a subfolder in **Settings**. To return to the full library, choose the original folder again.

</details>

<br>

## Configuration

These environment variables apply when you run Sheaf directly. Docker sets its own defaults in the [Dockerfile](Dockerfile).

| Variable | Local default | Purpose |
| --- | --- | --- |
| `SHEAF_DATA_DIR` | `./data` | Root folder for Markdown pages and images |
| `SHEAF_CONFIG_DIR` | `.sheaf` beside the root folder | Stores the selected folder and active sessions |
| `SHEAF_ADMIN_USERNAME` | Required | Admin username |
| `SHEAF_ADMIN_PASSWORD` | Required | Admin password |
| `SHEAF_SECURE_COOKIE` | `false` | Set to `true` for an HTTPS-only installation |
| `SHEAF_HOST` | `127.0.0.1` | Address the server listens on |
| `PORT` | `8080` | Port shared by the site and API |

To change the Docker host port, edit the first number in `"8080:8080"` in your chosen Compose file. For example, `"9090:8080"` makes Sheaf available on port 9090.

<br>

## Updates and backups

<details>
<summary><strong>Update a Docker installation</strong></summary>

Back up your library first. Use the same project folder and keep any changes you made to the volume mounts. If you're upgrading from a version without sign-in, [set the admin credentials](#set-up-the-admin-account) before updating.

**Docker Hub** users can pull the latest image and restart Sheaf.

```sh
docker compose -f compose.yml pull
docker compose -f compose.yml up -d --wait
```

**Source builds** need the updated source files in the project folder. Then rebuild the image.

```sh
docker compose -f docker-compose.yml up -d --build --wait
```

Open a familiar page and check that **Settings** still shows the folder you expect.

</details>

<details>
<summary><strong>What should I back up?</strong></summary>

Stop Sheaf while copying the library and settings. Include images, `_meta.json` files that store section titles and ordering, and the hidden `.trash` folder if you want to keep deleted items.

- **Docker** keeps the default library in `sheaf-data` and the selected folder in `sheaf-config`. Back up any additional host folders separately.
- **Local installations** use `data/` and `.sheaf/` by default. If you changed either path, back up the folders you selected.

Exclude `sessions.json` from backups so a restore can't bring back old sessions. Restore your files and settings to the same locations before restarting Sheaf.

</details>

<br>

## Contributing

See [Contributing to Sheaf](CONTRIBUTING.md) for the development setup, test commands and tips for reporting a bug.

## License

[MIT](LICENSE)
