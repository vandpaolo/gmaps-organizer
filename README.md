# gmaps-organizer

Sort your saved Google Maps places into fixed lists, starting from a Google Takeout export. Every place goes in its city list, plus one "what is it" list:

`Coffee` `Restaurants` `Bars` `Shopping` `Entertainment` `Tourism` `Nature` `Practical`

**Status: early work, not usable yet.** The tool is being added step by step.

Changing lists automatically goes against Google's terms and could affect your account. Use it at your own risk. This project is not affiliated with Google.

See the [plan](docs/plan.md) for what is coming.

## Your data stays private

Your export and everything made from it are ignored by git. `npm install` also turns on a check that blocks commits containing personal files, Google place IDs, email addresses or home folder paths.

## Development

Needs [Node.js](https://nodejs.org) 20 or newer.

```
npm install
npm run check
```
