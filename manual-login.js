const { launchBrowser } = require('./browser');
require('dotenv').config();

(async () => {
  let browser;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage();
    await page.goto('https://aternos.org/go/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    console.log('Headless Chromium opened Aternos using the configured persistent profile.');
    if (process.env.ATERNOS_USER && process.env.ATERNOS_PASS) {
      const loginFrame = page.frames().find(frame => frame.url().includes('aternos'));
      if (loginFrame && await loginFrame.$('input#user')) {
        await loginFrame.type('input#user', process.env.ATERNOS_USER, { delay: 50 });
        await loginFrame.type('input#password', process.env.ATERNOS_PASS, { delay: 50 });
        await loginFrame.click('button[type="submit"]');
        console.log('Submitted configured Aternos login credentials.');
      } else {
        console.log('Aternos login form was not shown; the persisted session may already be active.');
      }
    } else {
      console.log('Set ATERNOS_USER and ATERNOS_PASS to sign in when no persisted session exists.');
    }
    await new Promise(resolve => setTimeout(resolve, 5 * 60 * 1000));
  } catch (error) {
    console.error('Aternos login helper failed:', error);
    process.exitCode = 1;
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (error) {
        console.error('Could not close Chromium cleanly:', error);
        process.exitCode = 1;
      }
    }
  }
})();
