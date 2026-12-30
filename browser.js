const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

function getUserDataDir() {
  const configuredDir = process.env.PUPPETEER_DATA_DIR || '/data/puppeteer-profile';
  try {
    fs.mkdirSync(configuredDir, { recursive: true });
    fs.accessSync(configuredDir, fs.constants.R_OK | fs.constants.W_OK);
    return configuredDir;
  } catch (error) {
    if (configuredDir === './puppeteer-profile') throw error;

    const fallbackDir = path.resolve('./puppeteer-profile');
    console.warn(`⚠️ Cannot use Puppeteer profile directory "${configuredDir}": ${error.message}`);
    fs.mkdirSync(fallbackDir, { recursive: true });
    fs.accessSync(fallbackDir, fs.constants.R_OK | fs.constants.W_OK);
    console.warn(`⚠️ Using fallback Puppeteer profile directory "${fallbackDir}".`);
    return fallbackDir;
  }
}

async function launchBrowser() {
  const userDataDir = getUserDataDir();
  console.log(`🌐 Launching Chromium with profile "${userDataDir}".`);

  const headless = process.env.PUPPETEER_HEADLESS === 'false' ? false : 'new';

  return puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium',
    headless,
    userDataDir,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-zygote',
      '--window-size=1280,720',
    ],
    defaultViewport: { width: 1280, height: 720 },
  });
}

module.exports = { launchBrowser };
