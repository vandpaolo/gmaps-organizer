# Project plan

## Goal

Turn a messy set of saved Google Maps places into a small, fixed set of lists, without doing it by hand. Google Maps has no import for this, so we build the missing steps ourselves.

It is finished when:

1. Every saved place is in the right city list and in exactly one "what is it" list.
2. Permanently closed places, doubles and places in the wrong city have been found and dealt with.
3. The changes are in the Google Maps account itself, not just in a file.
4. Someone else can do the same with their own export by following the README.

## Target structure

Google Maps has no subfolders. A place is simply in several lists at once.

| Question | Lists | Rule |
|---|---|---|
| Where is it? | One per city or region | Always one. Checked with coordinates. |
| What is it? | Coffee, Restaurants, Bars, Shopping, Entertainment, Tourism, Nature, Practical | Always exactly one. Suggested from Google's own category. |
| How good is it? | S tier (max about 20), A tier | Optional, only for places you have been. Never set by the tool. |

**Why both lists:** the map shows a place with the icon of its list. City and tier lists have no icon of their own, category lists do. So the map shows at a glance what is a restaurant, a bar or a museum. If a category has to be split because it is too big, all parts get the same icon.

Dropped pins and bare addresses go in one extra list, Saved coordinates, without a city. Permanently closed places are removed. If a listing vanished from Google Maps, the tool looks for its current one and otherwise removes it.

## How it works

```
Takeout export -> merge -> scrape -> sort -> review by you -> apply to Google Maps -> verify
```

| Step | What it does | Needs login | State |
|---|---|---|---|
| Merge | One row per unique place, from all lists | No | Works |
| Scrape | Category, address, coordinates, open or closed | No | Works |
| Sort | Suggests category and city, finds moved listings, flags doubtful places | No | Works |
| Review | You correct the suggestions in a spreadsheet | No | First version |
| Apply | Playwright adds places to lists | Yes | Works |
| Cleanup | Playwright takes places out of wrong lists, with undo | Yes | Works |
| Verify | Compares a new export with the reviewed file | No | To build |

## Safety rules

**Personal data**
- The repo is public. Exports, scraped data, review files, list settings and browser profiles never go in it. They live in git-ignored folders.
- Examples and tests use invented lists and well-known landmarks only, never a real export.
- An automatic check blocks personal files before they are committed.
- The tool sends nothing anywhere except to Google Maps.

**Your Google account**
- Keep a read-only copy of the original export before starting.
- Apply does a dry run by default and shows what it would change.
- Adding comes first. Removing is a separate step, only after the adds are verified.
- Every change is logged, so a run can resume and be undone.
- Your password is never handled by the tool: you log in yourself in a normal browser window.

## Milestones

Each milestone is one branch and one pull request. The next one starts when the previous one is merged.

### M1. Public repo with a safe base
Repo, licence, README, ignore rules, the personal data check, and dependencies without known vulnerabilities.
**Done when:** a fresh clone installs, and committing a personal file is refused.

### M2. Merge and scrape
The two working steps, plus tests on an invented export.
**Done when:** a full export is processed, and stopping and restarting loses nothing.

### M3. Sort and location check
Category rules, wrong-city detection, double lists, places without a city, and a cleanup list.
**Done when:** every place has a suggestion or a clear reason why not.

### M4. Review
A review that is quick to do: doubtful places first, sure ones in bulk. Edits are checked for typing mistakes and never overwritten.
**Done when:** the owner has reviewed and approved their own full set.

### M5. Apply: adding
Dry run, then 10 places, then one city, then everything.
**Done when:** a new export shows all approved places in their new lists.

### M6. Apply: cleanup
Remove places from wrong lists, merge double lists, handle closed places. Includes undo.
**Done when:** a new export matches the reviewed file.
**Still to do:** renaming lists to one style, merging double lists, and places that are only in "Starred places".

### M7. Inbox
Save new places to one list, Inbox. The tool reads it straight from Google Maps, finds the category and city, makes a city list if needed (from 3 places, otherwise a country list), and empties the inbox.
**Done when:** a new place ends up in the right lists without an export.

### M8. Usable by others
Guided setup, support for Windows, Mac and Linux, city centres looked up automatically, and Google Maps in other languages.
**Done when:** a second person completes it with only the README.

## Risks

| Risk | What we do |
|---|---|
| Automating Google Maps goes against Google's terms and could affect an account | Say so clearly in the README, go slowly, stop at the first sign of a block |
| Google blocks login in an automated browser | Test this first in M5, using a normal Chrome with its own profile |
| Google changes its pages and the tool breaks | Keep all page selectors in one file, stop after repeated errors |
| Google's category is wrong or missing | Flag it for review, never guess silently |

## Decisions

- Closed places are removed, not archived.
- A single place outside every list stays with its city if it is a day trip (up to 100 km). Otherwise it goes in a region or country list.

- A list can hold more than 500 places, so big categories are not split.
- The category icon wins on the map, also for places in a tier list. Categories are added after the city.
- Lists shared with other people are only changed when asked for.

## Open questions

1. Is a spreadsheet good enough for reviewing, or is a small local web page better? Decide at the start of M4.
2. Which list names: English or local?
