# Shredsheet Career

A homebrew career mode for Rock Band 3 Deluxe, built from "The Shredsheet".
It runs entirely in the browser: no install, no account, no server.

## What's in the folder

| File | What it is |
|---|---|
| `index.html` | The control panel: set up your band, browse venues, record sets, buy gear, track rewards. |
| `overlay.html` | The stream overlay for OBS (transparent background). |
| `data.js` | Every venue, class and tier, exported from the Shredsheet. |
| `map.js` | The world map (countries and US states) and each city's position on it. |
| `core.js` | The rules: venue access, bonus stars, fans, Plane ranks, gear, random events. |
| `panel.js`, `style.css` | The control panel's code and look. |
| `tools/build_data.py` | Rebuilds `data.js` from an Excel export of the Shredsheet. |

## Putting it online (GitHub Pages, free)

1. Create a GitHub account if you don't have one, then make a new **public** repository (for example `shredsheet-career`).
2. On the repository page, choose **Add file → Upload files**, drag in everything from this folder (keep `tools/` too), and commit.
3. Go to **Settings → Pages**. Under "Build and deployment", set Source to **Deploy from a branch**, pick the `main` branch and the `/ (root)` folder, and save.
4. After a minute, your site is live at `https://YOUR-NAME.github.io/shredsheet-career/`. Share that link with friends.

You can also just double-click `index.html` to run it from your own computer, but the stream setup below works best with the online version.

## How saves work

Each career is saved in the browser that created it. Several careers can live side by side (pick one from the menu at the top right).
Nothing is uploaded anywhere, so friends using the same link each have their own careers.
Use **Settings → Export this career** to back up a career or move it to another browser, and **Import a career** to load it.

## Streaming with OBS

1. **Overlay:** In OBS, add a **Browser** source. Paste the overlay link from the app's **Settings** tab, set the size to 1920 × 1080, and keep the background transparent.
2. **Control panel:** In OBS, open **Docks → Custom Browser Docks** and add the site's address (the `index.html` page).
   OBS docks and Browser Sources share the same storage, so anything you record in the dock appears on the overlay within a second or two.
3. Run your career from the OBS dock. If you started it in Chrome or Firefox first, Export it there and Import it in the dock.

Overlay link options (add them to the end of the link):

| Option | Effect |
|---|---|
| `&pos=br` | Corner: `bl` (default), `br`, `tl` or `tr` |
| `&scale=1.3` | Make it bigger or smaller |
| `&hidereward=1` | Show "???" for a venue's reward until you clear it |

## The map

The Venues tab opens on a world map. Gold markers are cities with venues you can play now, green ones are cleared, and grey ones are locked.
Tinted US states are within your reach at your current tier. Scroll or use +/− to zoom, drag to move, and click a city to see its venues.
The buttons above the map jump to your home region, North America, Europe, Asia-Pacific, South America or the whole world.
Switch to **List** for the old scrolling list with an area filter.

If you add a new city to the Shredsheet, it also needs a position: add its latitude and longitude to `tools/coords.json` and rebuild the map
with `tools/build_map.mjs` (needs Node.js; run `npm install d3-geo topojson-client topojson-simplify world-atlas us-atlas` in `tools` first).

## Rewards and pack tracklists

The Rewards tab lists every pack and album song by song, so nobody has to look up what's in "Weezer 02". Tick songs one at a time,
or tick the pack's own box for all of them. **Copy my to-download list** copies everything still to get, grouped by pack.

The tracklists (835 songs across 160 packs and albums) come from Wikipedia's yearly Rock Band DLC tables and live in
`tools/pack_tracklists.txt`. If you change a pack reward in the Shredsheet, add its tracklist there, then run
`python3 tools/match_packs.py` (it reports any reward it can't match, or whose song count disagrees with the "(N-song pack)" label)
and rebuild `data.js` with `tools/build_data.py`.

## Clone Hero mode

Turn on **Settings → Clone Hero mode** to play a career in Clone Hero instead of Rock Band 3 Deluxe. It's per career and can be
switched back at any time (Rock Band ticks and downloads are kept).

- **Song library:** the Owned songs tab becomes **Song library**. Choose Clone Hero's `songs.txt` (one `Artist , Song` per line)
  or paste it in; importing replaces the library. Random events pick their songs from it.
- **No song unlocks:** venues play for fans and cash only. Rewards are hidden on venue cards, in the set dialog and on the
  overlay, the Rewards tab disappears, and a first clear says "Venue cleared!".
- **Genres:** gear still uses Rock Band's genre list. Clone Hero genres are free-form, so the set dialog and Gear tab remind
  players to pick the closest match.
- The live spectator link sends the library's size, not the whole list, to keep it small.

## Gear

The **Gear** tab sells real-world instruments: 37 pieces across guitar, bass, drums, keys and vocal mics, from a $1,000 Casio to a
$1,000,000 '59 Les Paul. Own as many as you like and equip one per part; only the equipped gear for the instrument member 1 plays
counts (Pro Guitar uses guitar gear, Harmonies uses mics, and so on). Each piece adds bonus stars per song that fits its rule:

- **Genre gear** (most of the catalog): +1 or +2 per song in the genres it's known for. The set dialog adds a Genre column.
- **Difficulty gear**: starter gear pays +1 on parts at 3 dots (Moderate) or easier; shred gear like the Ibanez JEM or a
  double-pedal kit pays +2 at 5 dots (Nightmare) or harder. The set dialog adds a column for your part's difficulty in dots.
- **Legendary gear** (about $1,000,000): +2 per song at 4 dots or harder and +1 on every other song.

The catalog lives in `GEAR` in `core.js`. Each entry has a part, price, star bonus and rule (`genres`, `minDiff`, `maxDiff`,
`else`), so adding or rebalancing gear is a one-line change. The genre list matches Rock Band 3's genres.

**Challenges were retired.** Fans a career already earned from challenges still count (shown as "Challenges (retired)" on the
Band tab); nothing new can be logged.

## Booking shows and random events

Press **Book this show** on a venue (or **Record a set** on one you haven't booked) and the app asks you to confirm. Once you do,
it may roll a random event for that show. Set the chance (default 25%, or 0% to turn events off) and switch individual events
off under **Settings → Random events**. Each show rolls once; cancelling and re-booking keeps the same result until you
record a set there. Events and their effects are in `EVENTS` in `core.js`:

- **Good:** Promoter's bet (average 4★+ for +50% ticket sales), Viral clip (5★ ticket draw tonight), Merch rush (+50% cash),
  Critic in the crowd (4★+ on every song for +25% bonus stars).
- **Twists:** Encore request (a random owned song added at the end; 4★+ for +2 bonus stars), Radio request (open with a random
  owned song; 3★+ for +25% ticket sales), Shuffle night (the whole set is random owned songs, requirement waived; +1 bonus star
  per song at 4★+). The encore and radio songs don't have to meet the venue's requirement.
- **Bad:** Scalpers (−25% ticket sales), Rowdy crowd (−20% repair bill unless every song is 5★+).

Song-picking events draw from the songs on the Owned songs tab plus rewards ticked as downloaded. The event shows on the venue
card, in the set dialog (with the picked songs on their rows), and on the stream overlay.

## Owned songs

The **Owned songs** tab has a box for each game whose on-disc songs a player can bring into Rock Band 3 Deluxe: Rock Band,
Rock Band 2, Rock Band 3 (ticked by default), Rock Band 4, Lego Rock Band and Green Day: Rock Band. Open a game to untick single songs.
Rock Band's "Enter Sandman", "Paranoid" and "Run to the Hills" weren't in the official export, so they start unticked.
Any reward song that's also on an owned disc is ticked automatically in the Rewards tab and left off the to-download list
(owning Green Day: Rock Band covers the Dookie and American Idiot albums and most of Green Day 03).
The setlists live in `tools/disc_tracklists.txt`; `tools/build_data.py` adds them to `data.js`.

## Live spectator link

Friends can watch a read-only copy of the whole panel that updates as you play.

1. Open the panel from your GitHub Pages site (not a file on your computer).
2. Go to **Settings → Live spectator link** and follow the link to create a GitHub token with only the **gist** scope.
3. Paste it and press **Start sharing**. Send friends the link it gives you (`…/?watch=<gist id>`).

Your panel sends your career to a secret gist a few seconds after each change, and spectator pages check for updates every 30 seconds.
Spectators can browse every tab, the map and the filters, but can't change anything, and nothing is saved in their browser.
**Pause sharing** freezes what they see; **Stop sharing** deletes the gist and ends the link. The token is kept in your browser only
and is never part of an export. Sharing is set up per browser, so if you play from an OBS dock, set it up in the dock.

## Elite venues

Elite venues are 7-song shows in cities the rest of the map doesn't cover (Dubai, Shanghai, Hong Kong, Seoul, Singapore, Manila, Mumbai,
Johannesburg, Cairo, Santiago, Bogotá and Warsaw). They open at Plane II (30,000 fans), award no song, and pay 300 fans per star and a
$12 cut per ticket. They live in `tools/elite_venues.json`, not in the Shredsheet, and `tools/build_data.py` merges them into `data.js`.
To add more, add an entry there (with its latitude and longitude), rebuild `data.js`, and rebuild the map.

## Cash, travel and boosts

**Ticket draw.** Every career starts with a 3★ ticket draw: each song sells tickets as if it earned at most 3 stars, however well
you played. Fans are never affected. Raise it permanently on the Cash tab: Street team 3.5★ ($6,000), Publicist 4★ ($40,000),
Booking agent 4.5★ ($200,000), Tour promoter 5★ ($600,000, which also turns on the sold-out bonus). Even at 3★, a full clear of
any city pays more than the flight there. Prices live in `ECONOMY.drawLevels` in `core.js`.


Every gig pays ticket sales: venue capacity × how full the room was (your stars out of 5 per song) × your cut per ticket for that venue tier.
Every song at 5 stars or better adds a sold-out bonus, and a repeat show at a venue you've already played pays half.
Leaving your home city costs a flat fare per trip (gas, tour bus, flights or international flights, depending on how far from home the city is). Dual Citizenship cities travel free, and so does the city of your last gig, so a city costs one fare however many of its venues you play in a row.
Cash buys one-gig boosts on the **Cash & boosts** tab; boost prices rise with your Fame tier.

All of these numbers live in the `ECONOMY` block at the top of `core.js`, so they're easy to tune.

## Updating the venues or classes

The text of every venue and class comes from the Shredsheet. To pull in changes:

1. In Google Sheets, choose **File → Download → Microsoft Excel (.xlsx)** and save it as `tools/shredsheet.xlsx`.
2. In the `tools` folder, run `pip install openpyxl` once, then `python build_data.py`.
3. Move the new `data.js` up into the main folder (replacing the old one) and upload it to GitHub.

Careers keep working after an update, because each venue is identified by its name and location.
Adding, removing or re-sorting rows is safe. Renaming a venue (or changing its Location) makes it count as a new venue, so a career that had completed it loses that record.

Class **wording** updates automatically, but the **math** for each class lives in `core.js` (`computeBonuses`).
If a class's rule changes, that function needs a matching edit.
