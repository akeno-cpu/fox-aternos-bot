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
| `PUPPETEER_DATA_DIR` | Chromium profile directory; defaults to `/data/puppeteer-profile`. |
| `PUPPETEER_EXECUTABLE_PATH` | Chromium executable path; defaults to `/usr/bin/chromium`. |

Copy `.env.example` to `.env` for local development and fill in the values. The bot loads `.env` when present and also accepts variables supplied by the process manager or hosting platform.

## Deploy on Deplexo with Docker

1. Push this repository to GitHub and create a Docker application on Deplexo using the repository. Select the repository's root `Dockerfile` as the build source.
2. Add `DISCORD_TOKEN`, `ATERNOS_USER`, and `ATERNOS_PASS` in the Deplexo environment-variable settings. Add `DISCORD_CLIENT_ID` and, optionally, `DISCORD_GUILD_ID` to register slash commands. Add both webhook variables if status notifications should be sent.
3. Configure persistent storage mounted at `/data`. The bot stores its Chromium profile in `/data/puppeteer-profile`, so Aternos login sessions can survive container restarts. If `/data` is not writable, the bot logs a warning and uses a local `./puppeteer-profile` fallback, which is not persistent.
4. Build and deploy the container. The image installs Chromium and its Linux libraries and starts the bot with `node bot.js`.
5. Invite the bot to your Discord server with the required application-command and message permissions. If using prefix commands, enable the Message Content intent in the Discord Developer Portal.
6. Run `/status` or `!status` to verify the bot and Aternos session. If no persisted session exists, the bot signs in with `ATERNOS_USER` and `ATERNOS_PASS`.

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
