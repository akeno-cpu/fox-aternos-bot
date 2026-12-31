const {
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  WebhookClient,
} = require('discord.js');
const { launchBrowser } = require('./browser');
require('dotenv').config();

console.log(`📦 Docker build: ${process.env.BUILD_ID || 'source checkout'}`);
console.log(`🧭 Puppeteer cache: ${process.env.PUPPETEER_CACHE_DIR || 'default'}`);

const ATERNOS_GO_URL = 'https://aternos.org/go/';
const ATERNOS_SERVERS_URL = 'https://aternos.org/servers/';
const activeBrowsers = new Set();
let sharedBrowser = null;
let actionQueue = Promise.resolve();
const slashCommands = [
  new SlashCommandBuilder().setName('start').setDescription('Start the Aternos server'),
  new SlashCommandBuilder().setName('stop').setDescription('Stop the Aternos server'),
  new SlashCommandBuilder().setName('status').setDescription('Show Aternos server status'),
];

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

client.on(Events.Error, error => {
  console.error('❌ Discord client error:', error);
});

const webhookId = process.env.WEBHOOK_ID?.trim();
const webhookToken = process.env.WEBHOOK_TOKEN?.trim();
let statusWebhook;
const validWebhookId = Boolean(webhookId && /^\d+$/.test(webhookId));
const validWebhookToken = Boolean(webhookToken && !webhookToken.startsWith('your-'));

if (validWebhookId && validWebhookToken) {
  statusWebhook = new WebhookClient({ id: webhookId, token: webhookToken });
} else if (webhookId || webhookToken) {
  console.warn('⚠️ WEBHOOK_ID and WEBHOOK_TOKEN must contain real webhook credentials; webhook updates are disabled.');
} else {
  console.warn('ℹ️ WEBHOOK_ID and WEBHOOK_TOKEN are not set; webhook updates are disabled.');
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function closeBrowser(browser, reason) {
  try {
    await browser.close();
  } catch (error) {
    console.error(`⚠️ Could not close Chromium${reason ? ` (${reason})` : ''}:`, error);
  }
}

async function ensureAternosLogin(page) {
  await page.goto(ATERNOS_SERVERS_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  const initialPageText = await page.evaluate(() => document.body.innerText).catch(() => '');
  if ((await page.title()).includes('Just a moment') || initialPageText.includes('Performing security verification')) {
    throw new Error('Aternos is showing a Cloudflare security check. Use PUPPETEER_HEADLESS=false locally and complete the check in Chromium.');
  }

  try {
    await page.waitForSelector('div.server-body', { timeout: 15000 });
    console.log('🔐 Reusing the persisted Aternos login session.');
    return;
  } catch (_) {
    // The server card may load slowly or the session may be missing.
  }

  await page.goto(ATERNOS_GO_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await delay(3000);

  const alreadyLoggedIn = await page.$('a[href="/servers/"]');
  if (alreadyLoggedIn) {
    console.log('🔐 Aternos session is already logged in.');
    await alreadyLoggedIn.click();
  } else {
    const loginFrame = page.frames().find(frame => frame.url().includes('aternos'));
    if (!loginFrame) throw new Error('Aternos login form was not found.');

    const cloudflareChallenge = await page.$('iframe[src*="challenges.cloudflare.com"]');
    if (cloudflareChallenge) {
      throw new Error('Aternos is showing a Cloudflare challenge. Run manual-login.js with PUPPETEER_HEADLESS=false, complete the challenge/login, and preserve the Chromium profile.');
    }

    await delay(3000);
    const usernameInput = await loginFrame.$('input#user');
    if (!usernameInput) throw new Error('Aternos login form is missing its username field.');

    if (!process.env.ATERNOS_USER || !process.env.ATERNOS_PASS) {
      throw new Error('No persisted Aternos session found. Set ATERNOS_USER and ATERNOS_PASS.');
    }

    console.log('🔐 No persisted session found; signing in with configured Aternos credentials.');
    await loginFrame.type('input#user', process.env.ATERNOS_USER, { delay: 50 });
    await loginFrame.type('input#password', process.env.ATERNOS_PASS, { delay: 50 });
    await loginFrame.click('button[type="submit"]');

    try {
      await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 });
    } catch (error) {
      console.warn('⚠️ Aternos login navigation timed out; checking the session on the server page.');
    }
  }

  await page.goto(ATERNOS_SERVERS_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('div.server-body', { timeout: 20000 });
  console.log('✅ Aternos login session is ready.');
}

async function openServerPage(page) {
  await page.goto('https://aternos.org/server/', { waitUntil: 'domcontentloaded', timeout: 60000 });

  try {
    await page.waitForSelector('#start, #stop', { timeout: 30000 });
  } catch (error) {
    const title = await page.title().catch(() => 'Unknown');
    const url = page.url();
    throw new Error(`Aternos server controls did not load (URL: ${url}, title: ${title}).`);
  }
}

async function handleGoogleVignette(page) {
  try {
    const frame = page.frames().find(item => item.url().includes('google_vignette'));
    if (frame) {
      await page.evaluate(() => {
        const element = document.querySelector('#google_vignette');
        if (element) element.remove();
      });
      console.log('🛑 Dismissed #google_vignette.');
    }
  } catch (error) {
    console.warn('⚠️ Could not dismiss the Google vignette:', error.message);
  }
}

async function handleDialogs(page) {
  try {
    const dialogSelector = 'dialog.alert.alert-danger';
    if (await page.$(dialogSelector)) {
      await page.click('dialog.alert.alert-danger button.btn.btn-danger');
      console.log('🛑 Dismissed the Aternos alert dialog.');
    }
  } catch (error) {
    console.warn('⚠️ Could not handle the Aternos alert dialog:', error.message);
  }
}

async function handleAdStartPopup(page) {
  try {
    const adDialog = await page.$('dialog.alert.alert-success');
    if (adDialog) {
      const startButton = await page.$('dialog.alert.alert-success button.btn-success');
      if (startButton) {
        await startButton.click();
        console.log('📺 Confirmed the Aternos advertisement dialog.');
      }
    }
  } catch (error) {
    console.warn('⚠️ Could not handle the Aternos advertisement dialog:', error.message);
  }
}

async function readServerInfo(page, maxAttempts = 1, expectedStatus) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const status = await page.evaluate(() => {
      if (document.querySelector('div.status.online')) return 'Online';
      if (document.querySelector('div.status.offline')) return 'Offline';
      if (document.querySelector('div.status.loading')) return 'Loading';
      if (document.querySelector('div.status.preparing')) return 'Preparing';
      if (document.querySelector('div.status.queue')) return 'In Queue';
      return 'Unknown';
    });

    const ip = await page.$eval('span#ip', element => element.textContent.trim()).catch(() => 'N/A');
    const players = await page.$eval('div.live-status-box-value.js-players', element => element.textContent.trim()).catch(() => 'N/A');
    const version = await page.$eval('span#version', element => element.textContent.trim()).catch(() => 'N/A');

    const reachedExpectedStatus = expectedStatus && status === expectedStatus;
    const reachedStableStatus = !expectedStatus && (status === 'Online' || status === 'Offline');
    if (reachedExpectedStatus || reachedStableStatus || attempt === maxAttempts - 1) {
      return { status, ip, players, version };
    }

    console.log(`🔄 Waiting for server status (attempt ${attempt + 1}/${maxAttempts}).`);
    await delay(2000);
  }

  throw new Error('Unable to read Aternos server status.');
}

async function getSharedBrowser() {
  if (sharedBrowser?.connected) return sharedBrowser;

  sharedBrowser = await launchBrowser();
  activeBrowsers.add(sharedBrowser);
  sharedBrowser.once('disconnected', () => {
    activeBrowsers.delete(sharedBrowser);
    sharedBrowser = null;
  });
  return sharedBrowser;
}

async function executeAternosAction(action) {
  const browser = await getSharedBrowser();
  const page = await browser.newPage();

  try {
    await page.setRequestInterception(true);
    page.on('request', request => {
      if (['image', 'stylesheet', 'font'].includes(request.resourceType())) {
        request.abort();
      } else {
        request.continue();
      }
    });

    await ensureAternosLogin(page);
    await openServerPage(page);

    if (action === 'start') {
      await handleGoogleVignette(page);
      const startButton = await page.$('#start');
      if (!startButton) throw new Error('Aternos start button not found.');
      await startButton.click();
      console.log('✅ Clicked the Aternos start button.');
      await handleDialogs(page);
      await handleAdStartPopup(page);
      return await readServerInfo(page, 30);
    }

    if (action === 'stop') {
      const stopButton = await page.$('#stop');
      if (!stopButton) throw new Error('Aternos stop button not found; the server may already be stopped.');
      await stopButton.click();
      console.log('🛑 Clicked the Aternos stop button.');
      await handleDialogs(page);
      return await readServerInfo(page, 15, 'Offline');
    }

    return await readServerInfo(page, 3);
  } finally {
    await page.close().catch(error => {
      console.error('Could not close the Aternos page cleanly:', error);
    });
  }
}

function queueAternosAction(action) {
  const actionPromise = actionQueue.then(() => executeAternosAction(action));
  actionQueue = actionPromise.catch(() => {});
  return actionPromise;
}

function formatServerInfo(action, info) {
  const title = action === 'status'
    ? 'Aternos server status'
    : `Aternos server ${action} request finished`;
  return [
    `**${title}**`,
    `**Status:** ${info.status}`,
    `**IP:** \`${info.ip}\``,
    `**Players:** ${info.players}`,
    `**Version:** ${info.version}`,
  ].join('\n');
}

async function sendWebhookStatus(action, info) {
  if (!statusWebhook) return null;

  try {
    await statusWebhook.send({
      embeds: [
        new EmbedBuilder()
          .setTitle(`Aternos server: ${info.status}`)
          .setDescription(`Action: ${action}`)
          .addFields(
            { name: 'IP', value: info.ip, inline: true },
            { name: 'Players', value: info.players, inline: true },
            { name: 'Version', value: info.version, inline: true },
          )
          .setTimestamp(),
      ],
    });
    return null;
  } catch (error) {
    console.error('❌ Failed to send the Aternos status webhook update:', error);
    return '⚠️ The server action completed, but the webhook status update failed.';
  }
}

async function runAndReport(action, sendReply) {
  const info = await queueAternosAction(action);
  const webhookWarning = await sendWebhookStatus(action, info);
  const response = formatServerInfo(action, info);
  await sendReply(webhookWarning ? `${response}\n\n${webhookWarning}` : response);
}

async function registerSlashCommands(readyClient) {
  const applicationId = process.env.DISCORD_CLIENT_ID || readyClient.user.id;
  const guildId = process.env.DISCORD_GUILD_ID?.trim();
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);
  const route = guildId
    ? Routes.applicationGuildCommands(applicationId, guildId)
    : Routes.applicationCommands(applicationId);

  console.log(`📝 Registering ${slashCommands.length} slash commands${guildId ? ` for guild ${guildId}` : ' globally'}.`);
  await rest.put(route, { body: slashCommands.map(command => command.toJSON()) });
  console.log('✅ Slash commands registered.');
}

client.once(Events.ClientReady, async readyClient => {
  console.log(`🤖 Bot started and logged in as ${readyClient.user.tag}.`);
  try {
    await registerSlashCommands(readyClient);
  } catch (error) {
    console.error('❌ Slash command registration failed:', error);
  }
});

client.on(Events.MessageCreate, async message => {
  if (message.author.bot) return;
  const command = message.content.trim().toLowerCase();
  if (!['!start', '!stop', '!status'].includes(command)) return;

  const action = command.slice(1);
  const statusMessage = await message.reply(`⏳ Running Aternos ${action}...`);
  try {
    await runAndReport(action, text => statusMessage.edit(text));
  } catch (error) {
    console.error(`❌ Failed to run prefix command ${command}:`, error);
    await statusMessage.edit('❌ Aternos action failed. Check the bot logs for details.');
  }
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand() || !['start', 'stop', 'status'].includes(interaction.commandName)) return;

  try {
    await interaction.deferReply();
    await runAndReport(interaction.commandName, async text => {
      await interaction.editReply(text);
    });
  } catch (error) {
    if (error?.code === 10062) {
      console.warn(`⚠️ Slash command /${interaction.commandName} expired before the bot could respond.`);
      return;
    }

    console.error(`❌ Failed to run slash command /${interaction.commandName}:`, error);
    if (interaction.deferred) {
      await interaction.editReply('❌ Aternos action failed. Check the bot logs for details.').catch(replyError => {
        console.error('❌ Failed to send the slash command error reply:', replyError);
      });
    }
  }
});

async function shutdown(signal) {
  console.log(`\n🛑 Received ${signal}; closing Chromium and Discord connections.`);
  await Promise.all([...activeBrowsers].map(browser => closeBrowser(browser, signal)));
  client.destroy();
  statusWebhook?.destroy();
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN is required.');
  process.exitCode = 1;
} else {
  console.log('🚀 Starting Aternos Discord bot.');
  client.login(process.env.DISCORD_TOKEN).catch(error => {
    console.error('❌ Discord login failed:', error);
    process.exitCode = 1;
    client.destroy();
  });
}

