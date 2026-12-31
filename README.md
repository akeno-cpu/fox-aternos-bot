# Aternos Discord Bot

A Discord bot that starts, stops, and reports the status of an Aternos Minecraft server using Puppeteer and Chromium.

## Features

- Slash commands: `/start`, `/stop`, and `/status`
- Prefix commands: `!start`, `!stop`, and `!status`
- A persistent Chromium profile for Aternos login sessions
- Optional Discord webhook status updates after each server action

## Required environment variables

| Variable | Required | Description |
| --- | --- | --- |
| `DISCORD_TOKEN` | Yes | Discord bot token |
| `ATERNOS_USER` | When no saved login session exists | Aternos username or email |
| `ATERNOS_PASS` | When no saved login session exists | Aternos password |

## Optional environment variables

| Variable | Description |
| --- | --- |
| `DISCORD_CLIENT_ID` | Discord application ID. Defaults to the logged-in bot's ID. |
| `DISCORD_GUILD_ID` | Register slash commands to this guild for faster updates. If omitted, commands are registered globally and can take time to appear. |
| `WEBHOOK_ID` | Discord webhook ID. Set together with `WEBHOOK_TOKEN` to enable status updates. |
| `WEBHOOK_TOKEN` | Discord webhook token. Set together with `WEBHOOK_ID` to enable status updates. |
| `PUPPETEER_DATA_DIR` | Chromium profile directory. In Docker, set `/data/puppeteer-profile`; relative paths are ignored in production. |
| `PUPPETEER_EXECUTABLE_PATH` | Optional Chromium executable override. Leave unset in Docker; the official Puppeteer image provides the matching Chrome Headless Shell. |

Copy `.env.example` to `.env` for local development and fill in the values. The bot loads `.env` when present and also accepts variables supplied by the process manager or hosting platform.

## Deploy on Deplexo with Docker

1. Push this repository to GitHub and create a **Background Worker** (or Worker) on Deplexo using the repository. Select the repository's root `Dockerfile` as the build source. This bot does not serve HTTP traffic and needs no public port.
2. Add `DISCORD_TOKEN`, `ATERNOS_USER`, and `ATERNOS_PASS` in the Deplexo environment-variable settings. Add `DISCORD_CLIENT_ID` and, optionally, `DISCORD_GUILD_ID` to register slash commands. Add both webhook variables if status notifications should be sent.
3. Configure persistent storage mounted at `/data` and set `PUPPETEER_DATA_DIR=/data/puppeteer-profile` in Deplexo. The image grants its non-root Puppeteer user access to that directory, where the Aternos login profile survives worker restarts. If Deplexo has an old `PUPPETEER_DATA_DIR=./puppeteer-profile` setting, replace it with the absolute path above. If `/data` is unavailable or not writable, the bot falls back to `/tmp/puppeteer-profile` and warns that the session will not persist.
4. Build and deploy the container. The Dockerfile uses the official Puppeteer `26.3.0` image, matching `package-lock.json`, so Chrome and its system libraries are supplied by the base image rather than downloaded in this project's build step. Do not set `PUPPETEER_EXECUTABLE_PATH` or `PUPPETEER_SKIP_DOWNLOAD` in Deplexo.
5. Invite the bot to your Discord server with the required application-command and message permissions. If using prefix commands, enable the Message Content intent in the Discord Developer Portal.
6. Confirm startup logs show `BUILD_ID=deplexo-puppeteer-26.3.0-singleprocess-20261231` and run `/status` or `!status` to verify the bot and Aternos session. Headless workers use Chromium single-process mode because some hosts restrict zygote child processes. If Aternos/Cloudflare presents a security check, automated login may not work; complete login manually in a permitted browser session and retain that profile in persistent storage.

Do not add `.env` or credentials to the repository. Configure secrets in Deplexo's environment-variable settings.

## Local development

```bash
npm install
cp .env.example .env
node bot.js
```

For local Docker testing:

```bash
docker build -t fox-aternos-bot .
docker run --rm \
  --env-file .env \
  -v fox-aternos-profile:/data \
  fox-aternos-bot
```

The bot expects one Aternos server account in the server list. Adjust the server selection logic if your account has multiple servers.

## License

MIT License — feel free to use and modify. Please credit the original author.

## Maintainer

Made with ❤️ by [@MrDeathFox](https://github.com/MrDeathFox).
