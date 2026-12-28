# gmaps-organizer

Sort your saved Google Maps places into fixed lists, starting from a Google Takeout export. Every place goes in its city list, plus one "what is it" list:

`Coffee` `Restaurants` `Bars` `Shopping` `Entertainment` `Tourism` `Nature` `Practical`

**Status: works, but still rough.** It has been used on one real account with about 1,900 places. Renaming and merging lists, and a simpler setup, are still to come.

Changing lists automatically (steps 7 to 9) goes against Google's terms and could affect your account. Use it at your own risk. This project is not affiliated with Google.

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

4. **Describe your lists:** `npm run lists` guesses what each of your lists is and writes `data/lists.json`. Check it, because the location check depends on it:

   | You want | Write |
   |---|---|
   | A city, checked by distance in km | `{"type": "city", "lat": 48.857, "lng": 2.352, "radius": 30}` |
   | A region or country | the same, with a bigger radius and `"region": true` |
   | A double of another list | `{"type": "city", "is": "PARIS"}` |
   | Your best places | `{"type": "tier", "tier": "S"}` (or `"A"`) |
   | A list to leave alone | `{"type": "other"}` |

   City lists with fewer than 3 places start as `other`, so look at those first. You can also add a city you don't have a list for yet.
5. **Find moved places:** `npm run moved` searches for places whose Google listing vanished, often because it was merged into a new one.
6. **Sort:** `npm run sort` writes `data/review.csv`, with the doubtful places on top, and totals in `data/summary.md`.

In `data/review.csv`, `action` says what will happen:

| Action | Meaning |
|---|---|
| `keep` | Goes in the `category` and `city` lists |
| `replace` | The same, but with the current Google listing |
| `remove` | Permanently closed, or no longer on Google Maps |
| `leave` | Not touched |

Not happy with how Google's categories are divided? Change `config/categories.json` and sort again with `npm run sort -- --force`. That replaces `review.csv` and keeps the previous one as `review.old.csv`.

## Change your lists in Google Maps

These steps use your normal Google Chrome, with a separate, empty profile. Google Maps has to be in English. Tested on Windows with WSL only.

Without `--yes`, `apply` and `cleanup` only show what they would do.

7. **Log in:** `npm run login` opens the Chrome window. Log in to Google there yourself; the tool never sees your password. Leave the window open. While it is open, other programs on your computer could control it too, so use it only for this.
8. **Add:** start small and look at the result on your map before doing more.

   ```
   npm run dry-run                          # checks review.csv and writes data/dry-run.csv
   npm run apply -- --sample --yes          # about 10 different places
   npm run apply -- --city PARIS --yes      # one city
   npm run apply -- --all --create --yes    # everything
   ```

   `--create` makes lists that do not exist yet. Lists you share with other people are skipped, unless you add `--shared`.
9. **Clean up:** takes closed places out of all your lists, and other places out of city lists they do not belong in. A place only leaves a list once it is in the right one.

   ```
   npm run cleanup -- --list PARIS --yes    # one city
   npm run cleanup -- --all --yes           # everything
   npm run cleanup -- --undo --yes          # puts back what was removed
   ```

   Undo cannot bring back places that no longer exist on Google Maps, and does not restore notes.

Expect 6 to 16 seconds per place, so hours for a big collection. Keep the computer plugged in and the lid open; the tool stops it from going to sleep. You can stop with Ctrl+C and run the same command again to continue. Every change is logged in `data/`.

Good to know:
- Give your category lists an icon and your city lists none. The map then shows what each place is.
- Lists can hold more than 500 places.
- "Starred places" is not in the "Saved" export, so those places are not included yet.
- Some places have no Save button (holiday homes) or cannot be deleted from a list. Those are reported and left as they are.

## Your data stays private

Your export and everything made from it are ignored by git. `npm install` also turns on a check that blocks commits containing personal files, Google place IDs, email addresses or home folder paths.

## Development

```
npm test        # tests, without using Google
npm run check   # privacy check
```
