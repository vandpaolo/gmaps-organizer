# gmaps-organizer

Sort your saved Google Maps places into fixed lists, starting from a Google Takeout export. Every place goes in its city list, plus one "what is it" list:

`Coffee` `Restaurants` `Bars` `Shopping` `Entertainment` `Tourism` `Nature` `Practical`

**Status: early work.** Collecting your places and looking up their details works. Sorting them and changing your lists is still to come.

Changing lists automatically goes against Google's terms and could affect your account. Use it at your own risk. This project is not affiliated with Google.

See the [plan](docs/plan.md) for what is coming.

## How to use it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npx playwright install chromium
```

1. **Export:** go to [Google Takeout](https://takeout.google.com), choose only "Saved", and unzip it in this folder so you have `Takeout/Saved/*.csv`. Keep a second copy somewhere safe. Your Google account has to be in English for now.
2. **Merge:** `npm run merge` puts all lists in one table, with each place once.
3. **Scrape:** `npm run scrape` looks up the category, address, coordinates and open or closed status of each place. It does not log in. Expect 10 to 20 minutes for 2,000 places. You can stop it with Ctrl+C and run it again: it continues where it was and retries errors.

The results are in the `data` folder.

## Your data stays private

Your export and everything made from it are ignored by git. `npm install` also turns on a check that blocks commits containing personal files, Google place IDs, email addresses or home folder paths.

## Development

```
npm test        # tests, without using Google
npm run check   # privacy check
```
