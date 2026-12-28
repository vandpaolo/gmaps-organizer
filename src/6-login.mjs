// Opens the separate Chrome window. Log in there, then run this again to check.
import { isLoggedIn, openChrome } from './chrome.mjs';

const { ctx } = await openChrome();
console.log(await isLoggedIn(ctx)
  ? 'Logged in. You can leave the window open or close it; the login is remembered.'
  : 'Not logged in yet. Log in to Google in the new Chrome window, then run this again.');
process.exit(0); // disconnects, the window stays open
