# Harbor Frame Generation boost-24

Harbor Frame Generation is a Windows build of [Harbor](https://github.com/harborstremio/harbor), a desktop app for watching films and series through Stremio addons, with **Boost** added to its built-in mpv player: AI frame generation, GPU upscaling and a GPU budget that keeps playback smooth. Everything runs inside Harbor; no other program is needed.

> If you are on boost-11 or older, install this release once by hand; from boost-12 on, updates install by themselves.

## New in boost-24

### Pictures without waiting
- **Cards show their picture at once.** A card asks for the picture that came with its list and for nothing else before it. On a slow connection a small copy stands there within about a second, and the sharp one takes its place; before, a page was not complete after twenty seconds, because ratings, banners and larger pictures shared the line. What is no longer on the screen gives its place up.
- **Anime above all.** The posters of a page of anime are up after about a second and a half where the first one took more than twelve, with one or two requests for each card instead of thirteen.

### The page of an anime
- **Nothing is stretched.** A background that is large enough fills the page. A smaller one is shown at its own size and fades into its colours, and where there is none the poster stands sharp on a calm ground, from the first moment on.
- More places are asked for a background, and what the network cut short is asked for again while the page is open.

### Scrolling
- **Less work for each frame.** Rows are put in place before you reach them, what is outside the window is neither laid out nor painted, cards do not come forward one after another under a mouse that stands still, and whatever can wait does until you slow down. A frame takes the page about 30% less work than before.
- **What you press while a page glides is what you get.** The page stops and the press counts, once, for what is under the mouse.
- **Rows that are ready before you are.** Pictures are fetched two widths of a row ahead, in the direction you move it, and the next titles well before its end. Moved with a touchpad, a row no longer jumps ahead when more titles arrive.
- **Collections open with their titles.** In quiet moments Harbor makes their first titles and covers ready: never while something plays, without the pictures on a slow connection, and not at all on one that Windows knows to be metered.
- "Measure how smooth scrolling is", under Settings > Report a bug, writes a line about each scroll to `player-log.txt`: how long the frames took, nothing else.

### Smaller things
- Two notes at the top of the player no longer touch, and the page for a title without a working source has a wider headline.

## boost-23

### The next episode is the next episode
- **"Next" opens another episode, always.** In seasons that come as one pack, Harbor now reads what the name of every file says: `S01E05`, `1x05`, `[05]`, "Part 2", a title without a number, the absolute numbers of anime, seasons that discs and broadcasts count differently. It used to take the largest file when a name was not clear, which is how the same episode could play again.
- **Two episodes in one file** are known as such. The player says "1–2", both are marked as watched, "next" goes to the third, and if you open the second one it starts at its own chapter.
- **When a pack does not have the episode, nothing else plays instead.** Harbor goes on to the next source, and if none has it, it says so.
- **Checked again once it plays.** If a link turns out to be the file you have just watched, Harbor leaves it for the next source by itself.
- **The same release goes on.** The next episode comes first from the pack that is playing, then from the same release, then from the rest: the same picture, sound and subtitles through a season, and it starts sooner.
- "Next" and "previous" wait until the episode they lead to is known, and two quick presses count as one.
- `player-log.txt` has one line for each episode: what was asked for, which file was taken and why. It holds no links and no keys.

## boost-22

### Pages that are there at once
- **A title opens with what is known.** Its picture, name and story stand on the page the moment you open it, and the cast and the episodes follow as they arrive. What Harbor has read once it keeps, so a second visit does not ask again; when you point at a poster it starts to get the page ready.
- **Pictures over open lines.** On Windows, pictures travel over connections that stay open to their hosts, instead of a new one for each. Rows fill sooner, and scrolling no longer stops while they do.

- **No stutter while a page opens.** The soft colours behind a page are drawn once instead of being blurred again for every frame, and the work that kept a page busy as it filled is spread out.

### Long names
- **At most two lines, never cut.** A long name is split where it is said in two breaths, at its colon if it has one, and the lines are set to the same width: the first one large, the second below it. Under posters, "Name: Subtitle" is two lines too.

### Collections
- **A collection opens like the front page**: its own picture, as large, fading into black.
- **A film series knows how far you are**: how many of its films you have watched, in Harbor or in Stremio, and one button for the next.
- **Surprise me** picks a title from the collection you are in, not one it gave you a moment ago.
- The rows of Arabic titles at the end of the front page are gone.

### New
- **How much time do you have?** Discover finds a film that is over within an hour and a half or two hours.
- **When it would end.** The page of a film says at what time it is over if you start now, less what you have seen of it.
- **Where were we?** After more than four days away from a series, its page shows the last episode you watched, with its story, above the episodes.
- Pages with a large picture come to rest when they open, unless Windows is set to show no animations.

### Subtitles and Boost
- **Gemini starts by itself, always.** With a Gemini key its Arabic subtitles come up on their own, also when the file or an addon has Arabic ones; those stay in the list, and what you choose yourself stays chosen.
- **The note about a video too heavy for the card** is there for three seconds and gone, and no longer part of the player bar. The choice it offered is in the Boost panel. A 1080p video that the card can do no longer brings it up by mistake.

## boost-21

### Anime, from the name to the last episode
- **Names as they are said.** An anime is called «مونستر» in Arabic letters, not «وحش»: Harbor knows the names of 4000 anime and writes the rest by their sounds. Type a name that way in the search and the anime comes first.
- **Pictures that fit.** Banners, the large picture of a title and posters are the title's own, in the largest size there is, and faces are no longer cut off. A banner keeps its picture, name and story while the page loads around it.
- **Seasons and episodes in order.** Seasons follow each other by number, films and specials have their own place, and a season is not listed twice.
- When one of the free services Harbor asks about anime is away, another one stands in, and a page no longer stays half empty.

### Choosing a source
- **A new page for the sources**: what you are about to watch at the top, then the sources with what matters about each. For an episode it tells the story of that episode only, for a film the film's.
- Problems of an addon, such as a subscription that has ended, are told once and in Arabic instead of filling the list with links that do not work. If your own debrid key is refused, the links your addons make with theirs stay.

### Your lists are yours
- **Watching a title no longer saves it.** On some computers everything in the history was marked as saved and could not be unmarked. Now one click on the mark takes a title off, and where the old fault has marked a whole history, Harbor offers to clear all the marks at once, or to keep them. Nothing leaves your history.
- The library searches and sorts by the names on its cards, and says when a list could not be loaded instead of calling it empty.

### Collections
- **The same pictures on every computer.** The covers of the built-in collections no longer depend on a TMDB key, on the day or on how fast the network was the first time.

### Everywhere
- **Harbor rests when you do.** The home page kept being drawn again while nobody touched it; now it is still, and rows far down cost nothing until you come near them.
- Pages stand still while they load, and posters no longer change after they have appeared.
- **More settings within reach**: automatic subtitle timing, which subtitle services are asked, your languages first in Discover, the time shift of the programme guide, and saving where you stopped to Trakt and Simkl.
- The player bar shows all of its buttons in small windows too.
- **The keyboard reaches everything.** Escape closes one thing at a time and gives the focus back to where you were, and PageUp, PageDown, Home and End move the page at once.
- If the addons do not answer, or a search cannot be asked, Harbor says so and offers to try again, instead of saying that there is nothing.
- Languages, teams and awards are named in Arabic, and one thing has one name in the whole app.

## boost-20

### Subtitles
- **Arabic starts by itself, always.** Whatever subtitles a film or an episode comes with, Harbor translates them into Arabic without a click, with Google when there is no Gemini key. If you choose another subtitle yourself, it stays for that title, and one button in the subtitles menu brings the automatic one back.
- **Plain, correct letters.** Subtitles are written in the Thmanyah typeface without any stretched letters, and Arabic letters join the way they should.
- Subtitles move up while the time bar shows, so it no longer covers them.
- A Gemini key that is refused is asked about once instead of for every text.

### Boost keeps your picture
- **Always at the resolution of your file.** Harbor no longer makes the picture smaller to have room for more frames. When the graphics card is short of room, only the number of new frames goes down, to twice the film's own at the least. The film's own frames are shown untouched.
- **If the card cannot do even that**, Harbor says so and asks you: play without Boost, or allow a smaller size for the new frames only. This is off until you choose it.
- `boost-log.txt` now says the size of the file and the size Boost works at, for every video.

### Pictures and the front page
- **Pictures no longer wait for the mouse.** Everything on screen and the row below it loads at once. A picture that fails is tried again for as long as you look at it, and other addresses for it are tried too.
- **A new banner movement.** Slides come in reading direction, never through black, with the Arabic name and story ready before they come.
- Posters are a tenth smaller, the numbers of the Top 10 stand still, every collection moves the same way under the mouse, and scrolling with the wheel is smoother.
- All row names are in Arabic, rows continue past their first page, and names in "Continue watching" are readable on any picture.
- **A collection opens at once** with what it showed last time, then with what is new.

### Names in full
- **No name ends in dots any more.** A long one takes a second line, then becomes a little smaller; only then does it fade out at the edge, and pointing at it shows all of it. Long stories have a "show more" button.
- The player's menus read from right to left like the rest of the app.

## boost-19

### Letterboxd lists come from your own address
- **Harbor no longer makes addresses of Stremboxd by itself.** Its developer asked for this along with the sign-in. The Letterboxd rows on the home, films and discover pages, the Letterboxd tab of the library and their settings are gone, and Harbor asks Stremboxd for no list on its own any more.
- **To have your lists again**, get your own address at [stremboxd.com](https://stremboxd.com) and paste it in **Addons**. It then works like any other addon. The way there is also in **Settings → Letterboxd**.
- **Reviews stay.** Switched on in **Settings → Letterboxd**, film pages show the reviews of letterboxd.com, now also without a user name. With yours, they show those of your friends too.

### Fixed
- The rows of an addon you add by its address, or from the community list, come to the home screen at once. Until now they came after a restart.

## boost-18

### Letterboxd: no more signing in
- **Harbor no longer asks for your Letterboxd password.** Signing in sent the password to Stremboxd, the service that connects Harbor to Letterboxd, and its developer asked for the sign-in to be removed. If you had signed in, the update deletes what was saved of it from your computer.
- **Only a user name is used now**, for what is public: watchlist, liked films, the popular list, the Top 250, lists you add by link, and reviews, those of your friends included. A watchlist you keep private no longer shows.
- Gone with the sign-in: the diary, friends and recommended rows, and rating or marking a film on Letterboxd from its page. If those rows were the only ones you had chosen, choose others in **Settings → Letterboxd**.
- Stremboxd's developer also says that lists asked for by apps like Harbor now get a notice instead, so the public rows may stay away as well. For any of these rows, get your own address at [stremboxd.com](https://stremboxd.com) and add it to Harbor like any other addon.
- Backup files no longer carry the sign-in. One you made while signed in still does: delete it and make a new one.

## boost-17

### Frame generation on new NVIDIA drivers
- **The frame generation plugin now comes inside the installer, built by this project.** The engine inside the published plugin has a known fault that can make it hang with NVIDIA drivers newer than 565. Ours carries the engine's own fix for it. It passed our tests on Windows, but those run without a graphics card: if you have an NVIDIA card with such a driver, your report is welcome.
- **Nothing else to install.** The parts of Microsoft's C++ runtime that Boost needs come with Harbor. On a computer without them Boost could not start.
- The plugin from earlier versions is replaced by itself the next time Boost starts. Boost then measures your card once more, which takes a few seconds at the first video.

### Fixed
- When the very first start of Harbor is a double click on a video, the setup no longer covers it: it waits until the video is closed.

## boost-16

### A new look
- **Every screen was drawn again**: home, title pages, player, search, sources, settings, library, live TV, first setup, windows, menus and messages. One scale of text sizes, one spacing grid, solid dark surfaces and clear contrast.
- **Made for the screen you have.** Text and posters are larger on a 1080p screen, fewer and bigger in a row, and the size follows the window. Your own "interface size" stays as you set it.
- **A real front page.** The banner fills the width with a sharp picture, the story and two clear buttons, and a thin bar shows when the next title comes.
- **Back is in the same corner everywhere**, the player included, and every player menu opens above the time bar in one shape. A player bar you arranged yourself stays as you left it.
- **Live TV reads better.** The guide keeps the titles of programmes in sight while you scroll, and its list view shows what comes next on the channel you point at.
- All themes still work. The menu of the ElegantFin and Feishin themes opens on the right side, and the light MinUI theme has readable buttons on the banner.

### The Thmanyah font
- The whole interface and the subtitles use the Thmanyah typeface, and nothing has to be installed. It belongs to [Thmanyah](https://font.thmanyah.com) and is not covered by this project's licence.
- Titles are stretched the way Arabic is set by hand. A switch in **Settings → Theme and appearance** (تمطيط العناوين) turns it off. Copied text, search and screen readers keep the plain word.

### Arabic
- **One voice.** All texts of Harbor and of its installer were read again and written in the same simple Arabic.
- **Names and stories of episodes in Arabic**, everywhere they are shown: lists, player, continue watching, history and the calendar.
- An Arabic search shows titles that answer it, no longer unrelated ones.

### Sources
- **An expired debrid subscription is said clearly**, with the date, and its sources are left out instead of failing one after another.
- Copies with Spanish as their only language come last, unless the title is Spanish or you chose Spanish.

### A new installer
- One dark window in Arabic: install, a thin progress bar, open Harbor. The folder and the desktop shortcut are under **Options**. Removing Harbor uses the same window.
- Automatic updates work as before.

## boost-15

### Faster and lighter
- **Pages open at once.** Library, calendar, settings and addons open in about 0.04 seconds instead of 0.34 in our tests, also the first time.
- **A lighter start.** Harbor reads a third less code before the first screen; the rest loads when it is needed.
- **Less work for the graphics card.** Blurred glass is now used only behind dialogs. Everywhere else a solid background takes its place, so scrolling is lighter and Boost has more of the card for itself.
- **One slow addon no longer holds the others.** All addons are asked at the same time, and the rows of an addon that does not answer stay as you saw them last.
- **Pictures at the size they are shown**, and Arabic names appear at once from the last visit.
- **A much smaller app.** Unused files are gone and heavy pictures were packed better, with no visible difference.

### Every setting checked
- All 322 settings were gone through one by one. **36 that did nothing, or not what they said, now work**: among them episode order, the TMDB score on posters, the poster effect, quality badges, quiet pause, and several picture and subtitle settings that never reached the player.
- Settings that need another one switched on now say so.
- Damaged values, a restart or a change of profile no longer lose settings.
- **Shortcuts work with the Arabic keyboard on**, with Shift too.
- **Escape closes one thing at a time**: the menu or window on top, not the page behind it.

### Player
- **The source you picked stays.** After switching to another source, Harbor went back to the first one when the PC woke from sleep, when the player restarted for a picture setting, when a source failed, and when casting or downloading. It now always uses the one you picked.
- **Whole subtitles.** A connection lost in the middle no longer passes for the end of a subtitle.
- Every button and option of the player bar works in both layouts.
- RTX HDR switched on while Boost runs comes on when Boost stops.

### Arabic from the first frame
- Every text is written in Arabic from the start, so English no longer shows for a moment before it changes.
- Season and episode numbers, dates, and the filters of the source list are in Arabic.
- **The programme guide opens at the present hour**, and rows that scroll sideways move the right way, with their arrows. In Arabic the guide opened far from now and some arrows never showed.

### Fixed
- The strict source filter compares file names with the English title, so right sources of films with an Arabic name are no longer hidden.
- The language of a source is no longer guessed from its size ("GB" was read as British English).
- A collection card whose picture cannot be loaded shows its name instead of an empty box.
- The Letterboxd ratings switch also counts when you are signed in.

## boost-14

### Sound
- **No more silent videos.** When the sound device you picked in Settings is unplugged, renamed or switched off, Harbor now plays through the Windows default, tells you once, and returns to your device when it is back. Before, the video played without sound.
- **Lost sound comes back.** If Windows drops the sound output in the middle of a video, Harbor opens it again and carries on from the same place.
- **Mute is visible.** While the sound is muted the player shows it, and a mute no longer stays for the next start.
- A sound test in **Settings → Player** plays through the device you pick.

### Boost
- **Steady picture.** Boost chooses the best size and frame rate for your graphics card once, when the video starts, and keeps it. It only goes down after several seconds of real trouble, and goes up only where you cannot notice it. Before, short peaks made it change again and again.
- **1080p stays 1080p.** The card is measured with the same steps playback uses, so a card that can do full 1080p is no longer held at 540p or 720p.
- **Your GPU limit means something.** At 80 % Boost uses up to 80 % for a better picture and stays under it. The panel shows the measured use next to your limit.
- **Smoother on G-Sync and FreeSync screens**, and on films in 24 frames shown on 60, 120, 144 and 240 Hz.
- **The right graphics card** is chosen on PCs and laptops with two.
- **A clear reason instead of a broken picture.** If frame generation cannot run, the light Smooth mode takes over and the panel says why.
- **The picture never stays frozen.** If a graphics card accepts the work but delivers nothing, Boost notices within seconds, gives the picture back and carries on in Smooth mode.
- A small text log (boost-log.txt, opened from the Boost panel) explains every decision. It holds no names, links or keys.

### Arabic subtitles
- **Arabic from the first line.** When a video has no Arabic subtitles, the lines are translated while it plays, from the subtitles inside the file, starting where you are. The first Arabic line usually shows within a second.
- **A ready Arabic subtitle always wins**, and a track you pick yourself is never replaced. "Off" stays off.
- **Better Arabic.** Names stay the same through the film, two speakers get two lines, long lines are split where a reader would pause, and punctuation sits on the right side. Finished translations are kept, so watching again needs no translation.

### Arabic everywhere
- About 1,500 texts that were still English are now Arabic: messages, menus, the source list, the player, sports, errors and the texts read aloud by screen readers. Dates, times and counts follow Arabic grammar.
- Names of films, people, channels and addons are left as they are. A film called "Home" no longer shows as the menu item.

### Home
- **Opens with pictures.** The banner, Continue Watching and posters you saw last time appear at once, also on a slow connection, and are refreshed quietly behind them.
- **Posters load by themselves.** A poster that failed to load tries again without touching it.
- **Collection cards no longer blink.** The cover stays until the moving picture is ready.

### Settings
- **Bigger and clearer.** Larger text, fields and buttons in every section, with nothing cut or overlapping from a small window up to 4K.
- New drop-down lists that work with the mouse, the keyboard and a remote.
- When one setting switches another off, both now say so.
- "Save video clip" moved from the **C** key to **K**: C also switches the second subtitle, so the clip was never saved.

### Fixed
- Opening a video or a stremio:// link while Harbor is closed now plays it. Before, Harbor only opened the home page.
- A title removed from the watchlist loses its mark everywhere at once.
- Closing the subtitle timing editor without saving brings the earlier subtitle back.
- Titles whose names are written in Arabic letters no longer disappear from Continue Watching.

## boost-13

### A cleaner source list
- **Only real sources.** Rows that are not videos are gone: recommendation lists ("Watch Next"), rating summaries, "join our Discord", "sync your debrid library", subscription notices, and links that only open a web page or YouTube.
- **Instant sources first.** Sources that start at once (cached on your debrid, marked ⚡, [+RD] or "instant") now always sit at the top, whatever your addon order.
- **Debrid links get time to start.** Debrid links can take 20-30 seconds to resolve on the debrid side; Harbor gave up after 18 seconds and bounced back to the list. It now waits up to 40 seconds.
- **No Torrentio-with-debrid source is added automatically anymore.** Real-Debrid refuses many requests coming from Torrentio's servers and plays an "Access denied" video instead. Plain Torrentio stays, and its torrents play through your own debrid key from your own connection.

### Arabic
- **Continue Watching** cards now show Arabic titles too.

## boost-12

### Updates install for real
- Downloaded updates now install reliably. Before, a hidden helper script was supposed to run the installer after Harbor closed, but it was often stopped first, so the same update downloaded again and again and never installed. The installer now runs directly when Harbor closes, or right away with **Restart now** (Harbor reopens when it is done).
- An update that was already downloaded is reused instead of downloaded again, and old update files are removed.

### Sources that actually play
- **Torrentio is always included.** Setups with only a small regional torrent addon (for example Peerflix, which mostly returns Spanish releases with a handful of peers) stalled on "Connecting". Torrentio's well-seeded releases are now always searched as well.
- **Message rows are hidden.** Some addons add rows that are messages, not videos ("searches disabled, use a debrid provider", "donation needed", "invalid key"). They no longer appear in the list.
- **No more endless "Connecting".** A torrent that has not started after 45 seconds has no usable peers; Harbor now moves on instead of waiting forever.

## boost-11

### Much faster updates
- **Parallel download.** Updates now download in 8 parallel pieces instead of one stream. On many connections a single download from GitHub crawled along for half an hour or more.
- **Resumes where it stopped.** Closing Harbor in the middle of an update download no longer throws it away: the next start continues from the pieces already saved.
- **Smaller installer.** ffmpeg and ffprobe now share one set of libraries instead of shipping two full copies, which makes the installer, and every update, considerably smaller.

### Collections
- **No more black blink on hover.** Collection cards with an animated hover picture hid their cover before the animation had loaded, so the card flashed black for a moment. The cover now stays until the animation is ready, and the cards are prepared for the hover effect in advance.

### Lighter Arabic titles
- Card titles are translated 25 at a time in one request instead of one request each, and synopses are only translated where they are shown (title pages, the banner, search), not for every card in every row. Pages fill in Arabic faster and use far less data.

## boost-10

### Fully Arabic
- **Arabic only.** The whole interface is now in Arabic, including hundreds of screens and messages that were still in English. The English and Portuguese interface options were removed.
- **Arabic titles and stories everywhere.** Cards, Top 10, the banner, search results and title pages show each title's Arabic name and synopsis. Harbor uses TMDB's official Arabic text when your TMDB key is set, and free Google Translate for anything still in English, so stories are readable in Arabic even without a key. Results are cached, so each title is looked up once.
- **Thmanyah font.** When the free Thmanyah font is installed in Windows, Harbor uses it for every text and for subtitles. If it is missing, a card on the home page links to the official download page (the font's license does not allow shipping it inside apps).
- **TMDB key prompt.** New users see a clear card explaining that their own free TMDB key turns on Arabic titles and Arabic search.

### Search
- **Search closes instantly.** Clicking outside the box or the new close button now always closes search. The empty area around the box was treated as a window-drag area, so clicks there were swallowed.
- **Lighter search screen.** The full-screen blur behind search was removed; it made typing and scrolling stutter on busy pages.
- **Arabic or English, both work.** An Arabic query is sent to TMDB as typed and to Cinemeta, anime and addon catalogs in English, so a title is found whichever language you type it in.

### Sources and playback
- **Broken sources are hidden.** Debrid links that still need downloading on the debrid side (they never start) and torrents with fewer than 3 seeders are no longer listed. If that would leave nothing, everything is shown.
- **Debrid keys now always work.** A Real-Debrid, AllDebrid, Premiumize or Debrid-Link key in Settings only reached the built-in Torrentio before, so with other addons (Peerflix, TorrentClaw and others) debrid links never appeared. Harbor now adds a Torrentio source wired to your key automatically.
- **Less stop-and-go buffering.** After a stall, the player refills a few seconds before resuming instead of one, so a slow moment becomes one short pause instead of a string of stutters.

### Arabic subtitles
- **Arabic first, always.** Arabic is now the first subtitle language, subtitles are on by default, and Harbor switches to an Arabic subtitle as soon as one arrives from your subtitle addons (SubDL, SubSource and others answer a few seconds after playback starts).
- **Instant translation.** When a title has no Arabic subtitle, the lines right where you are are translated with free Google Translate and shown within a second or two. With a Gemini key, the full subtitle is then translated with Gemini for better quality and replaces it; without a key, Google translates the rest.
- **Faster start.** Automatic translation starts 3.5 seconds into playback instead of 8, and it prefers a downloaded subtitle over one built into the video (reading a built-in subtitle from a torrent means fetching the whole file first).
- **More Gemini models.** Gemini 3.7 Flash, 3.1 Flash-Lite and the latest Flash alias were added to the list, and if Gemini runs out of quota mid-way, Google finishes the job instead of leaving English.

### Home page
- **Opens instantly.** The rows you saw last time are shown at once on the next start and refreshed in the background, instead of a blank page while every row loads.
- **No more gaps in rows.** Posters show right away while a better version is looked up, instead of leaving empty cards.
- **New Top 10 hover.** The poster lifts, turns slightly toward its number and catches a sweep of light, while the rank fills with colour and glows.
- **Collection cards fixed.** Hovering a collection card no longer makes its artwork spill past the rounded corners or overlap its neighbours.

## boost-9

### Faster torrent playback
- **New streaming engine.** Torrents now play through a streaming-first engine (from [TorrentPlayer](https://github.com/torrentplayer/torrentplayer)). It downloads the exact part of the file the player is about to show first. Large and 4K files start sooner, and a seek resumes in about a second instead of waiting for the download to catch up.
- **The player reports its position every second**, so the engine always fetches what comes next and switches at once after a seek.
- **Next episode in the background.** Past 60 % of an episode from a season pack, the start of the next episode is downloaded quietly, so it is ready when you get there.
- **Boost is unaffected.** Frame generation works on the decoded picture inside mpv, after the video arrives, so it behaves exactly as before. Faster seeks also refill Boost's head start sooner.
- If the new engine cannot start, the classic engine takes over automatically. It can be turned off in **Settings → Player → P2P**.

### VPN protection for torrents
- **Settings → Player → P2P → Connection protection**: send torrent traffic through a **SOCKS5 proxy** or an **in-app WireGuard tunnel** (paste your `.conf` file; no adapter or admin rights needed).
- **Kill switch.** In both modes nothing is sent until the proxy or tunnel is verified, and if it drops, torrent traffic stops instead of using your normal connection. Harbor never falls back to a direct connection while protection is on.

### Watched episodes are cleaned up for real
- The "Keep cached files for" setting now measures age from the last time a file was written. Windows did not update a folder's date when files deep inside it changed, so some files were removed too early and others were kept too long.
- A torrent still being watched is never removed while you watch it.
- Torrents left open when Harbor closed no longer keep downloading in the background at the next start (that kept their files "fresh" forever).
- Files saved with the **Download** button are not touched.

### Arabic subtitle translation works again
- Translation used `gemini-2.5-flash`, which Google no longer serves to new API keys, and a fallback model that was shut down in June 2026, so a newly added key always failed. Harbor now uses the current Gemini Flash models, picks the first one your key can use and remembers it.
- **New: automatic Arabic** (on by default, Settings → Library & Metadata). When a title has no Arabic subtitle, the selected subtitle (English first) is translated as soon as playback starts.
- A rejected key now shows a clear message.

### Home page
- **Bigger banner.** The "Your Streaming" row (Netflix, Disney+ and others) was removed and the banner takes its space.
- **Banner rules.** Every title in the banner now has a sharp, text-free backdrop of at least 1920 px (shown at full size) and a synopsis. Anime that had no synopsis now gets one from TMDB in English or AniList, translated to Arabic when a Gemini key is set. Only titles released in the last two years are shown, alternating films/series and anime, and the list refreshes every six hours.
- **Top 10.** Larger cards. Hovering a card slides the poster aside and lights up its rank number.

### Anime collections
- **Fixed cover art.** The anime collections now use 23 cover images that ship with the app, so every install looks the same. Before, tiles showed a backdrop from whatever title was trending, which differed from PC to PC.
- **Separate anime genres and moods.** Anime genres and anime moods have their own rows next to the anime rows; the main Genres and By mood rows are films and series only. Genre-style folders inside the Anime collection were merged into the matching genre, so nothing is listed twice.
- Collection tiles lift, zoom slowly into their art and glow softly on hover.

### Title pages
- The backdrop and title no longer change several times after a page opens. Harbor now waits for the details, picks one backdrop of at least 1920 px, fades it in once and keeps it. The 12-second backdrop rotation was removed (the gallery is still in the Media tab).

Earlier release notes are on the releases page.
