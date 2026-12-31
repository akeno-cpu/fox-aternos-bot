const fs = require('fs');
const os = require('os');
const path = require('path');
const puppeteer = require('puppeteer');

function getUserDataDir() {
  const configuredDir = process.env.PUPPETEER_DATA_DIR?.trim();
  const isProduction = process.env.NODE_ENV === 'production';
  let userDataDir;

  if (isProduction && configuredDir && !path.isAbsolute(configuredDir)) {
    console.warn(`⚠️ Ignoring relative PUPPETEER_DATA_DIR in production: "${configuredDir}".`);
    userDataDir = '/data/puppeteer-profile';
  } else {
    userDataDir = path.resolve(configuredDir || (isProduction ? '/data/puppeteer-profile' : './puppeteer-profile'));
  }

  try {
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.accessSync(userDataDir, fs.constants.R_OK | fs.constants.W_OK);
    console.log(`💾 Using Chromium profile directory "${userDataDir}".`);
    return userDataDir;
  } catch (error) {
    if (!isProduction || userDataDir === '/tmp/puppeteer-profile') throw error;

    const fallbackDir = '/tmp/puppeteer-profile';
    console.warn(`⚠️ Cannot use Chromium profile directory "${userDataDir}": ${error.message}`);
    fs.mkdirSync(fallbackDir, { recursive: true });
    fs.accessSync(fallbackDir, fs.constants.R_OK | fs.constants.W_OK);
    console.warn(`⚠️ Using temporary profile "${fallbackDir}"; its Aternos session will not persist across restarts.`);
    return fallbackDir;
  }
}

function isExecutable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch (_) {
    return false;
  }
}

function findManagedExecutable(cacheDir) {
  const candidates = [];

  function walk(directory) {
    if (!fs.existsSync(directory)) return;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (/^chrome-headless-shell$/.test(entry.name) || /^chrome$/.test(entry.name)) {
        candidates.push(fullPath);
      }
    }
  }

  walk(cacheDir);
  const headlessShell = candidates.find(file => file.includes('chrome-headless-shell') && isExecutable(file));
  if (headlessShell) return headlessShell;

  const chrome = candidates.find(file => /\/chrome-linux64\/chrome$/.test(file) && isExecutable(file));
  return chrome || null;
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

  if (process.env.PUPPETEER_IMAGE_CACHE_DIR || process.env.PUPPETEER_CACHE_DIR) {
    delete process.env.PUPPETEER_EXECUTABLE_PATH;
  }

  const cacheDirectories = [
    process.env.PUPPETEER_IMAGE_CACHE_DIR,
    path.join(os.homedir(), '.cache', 'puppeteer'),
    process.env.PUPPETEER_CACHE_DIR,
    chromiumTempDir,
  ].filter((directory, index, directories) => directory && directories.indexOf(directory) === index);
  const managedExecutable = cacheDirectories
    .map(directory => findManagedExecutable(directory))
    .find(Boolean);
  const executableOverride = process.env.PUPPETEER_EXECUTABLE_PATH?.trim();
  const resolvedExecutable = managedExecutable || executableOverride || await puppeteer.executablePath();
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
      ...(headless ? ['--no-zygote', '--single-process'] : []),
    ],
    defaultViewport: { width: 1280, height: 720 },
  });
}

module.exports = { launchBrowser };
