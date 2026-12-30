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

  const headless = process.env.PUPPETEER_HEADLESS === 'false' ? false : true;

  const chromiumTempDir = process.env.PUPPETEER_TEMP_DIR || '/tmp/puppeteer';
  fs.mkdirSync(chromiumTempDir, { recursive: true });
  fs.chmodSync(chromiumTempDir, 0o700);
  const crashpadDir = `${chromiumTempDir}/crashpad`;
  fs.mkdirSync(crashpadDir, { recursive: true });
  fs.chmodSync(crashpadDir, 0o700);

  process.env.HOME = process.env.HOME || '/tmp';
  process.env.TMPDIR = chromiumTempDir;
  process.env.CHROME_CRASH_HANDLER = '0';
  process.env.XDG_CONFIG_HOME = '/tmp';
  process.env.XDG_CACHE_HOME = '/tmp';

  if (process.env.PUPPETEER_CACHE_DIR) {
    delete process.env.PUPPETEER_EXECUTABLE_PATH;
  }

  const executableOverride = process.env.PUPPETEER_EXECUTABLE_PATH?.trim();
  const resolvedExecutable = executableOverride || await puppeteer.executablePath();
  console.log(`🧭 Chromium executable: ${resolvedExecutable}`);

  return puppeteer.launch({
    executablePath: resolvedExecutable,
    headless,
    userDataDir,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-software-rasterizer',
      '--disable-crash-reporter',
      '--disable-breakpad',
      '--disable-crashpad',
      '--disable-features=Crashpad',
      `--crash-dumps-dir=${chromiumTempDir}/crashpad`,
      '--window-size=1280,720',
    ],
    defaultViewport: { width: 1280, height: 720 },
  });
}

module.exports = { launchBrowser };
