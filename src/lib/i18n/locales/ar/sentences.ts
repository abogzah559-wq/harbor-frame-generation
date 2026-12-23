/**
 * Whole sentences with a name or a number in the middle, and the texts that
 * used to be put together in the code.
 */
const sentences: Record<string, string> = {
  // days
  "Today": "اليوم",
  "Born {year}": "مواليد {year}",
  "Episode: {length}": "الحلقة: {length}",

  // rows of films
  "Top Rated {genre} Movies": "أفلام {genre} الأعلى تقييمًا",
  "Top Rated {genre} Series": "مسلسلات {genre} الأعلى تقييمًا",
  "Top {genre} Movies": "أفضل أفلام {genre}",
  "Top {genre} Series": "أفضل مسلسلات {genre}",
  "Trending {genre} Movies": "أفلام {genre} رائجة",
  "Trending {genre} Series": "مسلسلات {genre} رائجة",
  "Recent {genre} Movies": "أفلام {genre} حديثة",
  "Recent {genre} Series": "مسلسلات {genre} حديثة",
  "New {genre} Movies": "أفلام {genre} جديدة",
  "New {genre} Series": "مسلسلات {genre} جديدة",
  "{genre} Movies from the {decade}": "أفلام {genre} من {decade}",
  "{genre} Series from the {decade}": "مسلسلات {genre} من {decade}",
  "{genre} Documentaries": "وثائقيات {genre}",
  "{genre} movies": "أفلام {genre}",
  "{genre} shows": "مسلسلات {genre}",
  "Movies from {year}": "أفلام سنة {year}",
  "Hidden Gems from the {decade}": "جواهر مخفية من {decade}",
  "Best of the {decade}": "الأفضل من {decade}",
  "From the {decade}": "من {decade}",
  "A Short Tonight: {genre} Under 90": "أفلام {genre} أقل من 90 دقيقة",
  "On {service}, picked for you": "اخترنا لك من {service}",
  "On {name}": "على {name}",
  "From {name}": "من {name}",
  "More from {name}": "المزيد من {name}",
  "Starring {name}": "من بطولة {name}",
  "Biggest hits from {name}": "أكبر نجاحات {name}",
  "No {genre} titles found on {service}.": "ما لقينا أعمال {genre} على {service}.",
  "Popular Movies in {language}": "أفلام مشهورة ب{language}",
  "Popular Series in {language}": "مسلسلات مشهورة ب{language}",
  "Top Rated Movies in {language}": "أفلام ب{language} الأعلى تقييمًا",
  "Top Rated Series in {language}": "مسلسلات ب{language} الأعلى تقييمًا",
  "New Movies in {language}": "أفلام جديدة ب{language}",
  "New Series in {language}": "مسلسلات جديدة ب{language}",
  "{genre} Movies in {language}": "أفلام {genre} ب{language}",
  "{genre} Series in {language}": "مسلسلات {genre} ب{language}",
  "{language} Movies from the {decade}": "أفلام ب{language} من {decade}",
  "Hidden Gems in {language}": "جواهر مخفية ب{language}",
  "French Films": "أفلام فرنسية",
  "Korean Films": "أفلام كورية",
  "Japanese Films": "أفلام يابانية",
  "Spanish-Language Films": "أفلام إسبانية",
  "Portuguese-Language Films": "أفلام برتغالية",
  "Italian Films": "أفلام إيطالية",
  "German Films": "أفلام ألمانية",
  "Hindi Films": "أفلام هندية",
  "Chinese Films": "أفلام صينية",
  "Russian Films": "أفلام روسية",
  "Turkish Films": "أفلام تركية",
  "Swedish Films": "أفلام سويدية",
  "Danish Films": "أفلام دنماركية",
  "Trailer for {name}": "إعلان {name}",
  "Your {name} library": "مكتبتك في {name}",
  "In your {name} library": "في مكتبتك على {name}",
  "{name} list": "قائمة {name}",
  "Channel {n}": "قناة {n}",
  "Movie {n}": "فلم {n}",
  "Series {n}": "مسلسل {n}",
  "All Episodes": "كل الحلقات",
  "Audio {n}": "صوت {n}",
  "Subtitle {n}": "ترجمة {n}",
  "number {n} overall": "رقم {n} من البداية",
  "No episodes match \"{q}\"": "ما فيه حلقات تطابق «{q}»",
  "Previous episodes": "الحلقات السابقة",
  "More episodes": "حلقات زيادة",
  "Mark all watched": "علّم الكل كمُشاهد",
  "In my list": "موجود في قائمتي",
  "Add to my list": "أضف إلى قائمتي",
  "Resume S{s} E{e}": "كمّل الموسم {s} الحلقة {e}",
  "Season {s} · Episode {e}": "الموسم {s} · الحلقة {e}",
  "No items found in this section.": "ما فيه شي في هذا القسم.",
  "Enlarge the picture of {name}": "كبّر صورة {name}",
  "{label} details": "تفاصيل {label}",
  "{from} to {to} minutes": "من {from} إلى {to} دقيقة",
  "{a} and {b}": "{a} و{b}",

  // people and awards
  "Film & TV awards": "جوائز الأفلام والمسلسلات",
  "Anime Awards & Recognition": "جوائز الأنمي",
  "Winners of {award}": "الفائزون بـ {award}",
  "{year} ceremony": "حفل {year}",
  "Recognized at {award}.": "له تكريم من {award}.",
  "Scroll awards left": "حرّك الجوائز يسار",
  "Scroll awards right": "حرّك الجوائز يمين",
  "Guest {n}": "ضيف {n}",

  // addons and the pages of other sites
  "Top on": "الأفضل في",
  "Ranked by the community of {site}.": "الترتيب حسب مجتمع {site}.",
  "Open {name} on {site}": "افتح {name} في {site}",
  "{site} is not answering right now. Try again in a moment.": "{site} ما يرد الحين. جرّب بعد شوي.",
  "Loading {name}…": "أحمّل {name}…",
  "{name} does not open inside other apps.": "{name} ما يفتح داخل البرامج الثانية.",
  "That's a normal security setting. Use the button below to open it in your browser instead.":
    "هذا إعداد أمان عادي. افتحه في متصفحك من الزر تحت.",
  "That's a normal security setting. Use the button below to rate in your browser.":
    "هذا إعداد أمان عادي. قيّم من متصفحك بالزر تحت.",
  "Copy to clipboard": "انسخ",
  "Setup · {name}": "إعداد {name}",
  "{name} won't load inside Harbor.": "{name} ما يفتح داخل Harbor.",
  "Open it in a regular browser, set it up there, then come back and paste the install link below.":
    "افتحها في متصفحك واضبطها هناك، بعدها ارجع والصق رابط التركيب تحت.",
  "Configure the addon above, then copy its manifest URL and paste it here. The web app can't catch the Install button automatically the way the desktop app does.":
    "اضبط الإضافة فوق، بعدها انسخ رابطها والصقه هنا. نسخة الويب ما تلقط زر التركيب لحالها مثل برنامج سطح المكتب.",
  "Paste the manifest URL, or click Install on the addon's configuration page above.":
    "الصق رابط الإضافة، أو اضغط زر التركيب في صفحة الإعداد فوق.",
  "Reading the addon": "أقرأ بيانات الإضافة",
  "Installed via {name}": "تركّبت عن طريق {name}",
  "Image of {name}": "صورة {name}",
  "Icon of {name}": "أيقونة {name}",

  // folders and lists
  "Create a folder by movie or series name": "سوّ مجلد باسم الفلم أو المسلسل",
  "Added to \"{name}\"": "انضاف إلى «{name}»",
  "Removed from \"{name}\"": "انحذف من «{name}»",
  "Created \"{name}\"": "سوّينا «{name}»",
  "Deleted \"{name}\"": "حذفنا «{name}»",
  "\"{name}\" and everything in it will be removed. This cannot be undone.": "بينحذف «{name}» وكل اللي فيه، وما تقدر ترجعه.",
  "Delete \"{name}\"? This can't be undone.": "تحذف «{name}»؟ ما تقدر ترجعه.",
  "Couldn't reach Letterboxd. Try refreshing.": "ما قدرنا نوصل لـ Letterboxd. جرّب تحدّث.",
  "Your Letterboxd watchlist is empty.": "قائمة مشاهدتك في Letterboxd فاضية.",

  // search
  "Looking for \"{q}\"": "أدوّر على «{q}»",
  "Magnet stream": "رابط ماغنت",
  "Streams directly from peers over your own connection.": "يشتغل مباشرة من المشاركين وعبر اتصالك أنت.",
  "Step {n}": "الخطوة {n}",

  // live TV
  "Add an M3U or Xtream playlist in Settings → Live TV to use the guide.":
    "أضف قائمة M3U أو Xtream من الإعدادات ← البث المباشر عشان تستخدم الدليل.",
  "This playlist hasn't been loaded yet, or it has no channels.": "القائمة لسا ما تحمّلت، أو ما فيها قنوات.",
  "Remove playlist \"{name}\"?": "تحذف القائمة «{name}»؟",
  "Loading channels…": "أحمّل القنوات…",
  "Showing {shown} of {total}. Refine the search to see more.": "تشوف {shown} من {total}. ضيّق البحث عشان تلقى الباقي.",
  "Add to tile {n}": "أضف للشاشة {n}",
  "Unmute this cell": "شغّل صوت هذي الشاشة",
  "Show controls": "اعرض الأزرار",
  "Hide controls": "أخفِ الأزرار",
  "Hide controls, full grid": "أخفِ الأزرار واملأ الشاشة",
  "If multiple streams are running, your IPTV provider may limit concurrent connections.":
    "إذا أكثر من قناة شغّالة، ممكن مزوّدك يحدد عدد الاتصالات.",
  "Most IPTV providers cap simultaneous streams per account (commonly 1–2). If a tile drops to \"Stream offline\" while others play, your provider may be throttling. Try closing a stream and retrying.":
    "أغلب المزوّدين يسمحون بقناة أو قناتين مع بعض لكل حساب. إذا وقفت شاشة والباقي شغّال، فغالبًا هذا السبب. سكّر وحدة وجرّب.",

  // matches
  "Quarter {n}": "الربع {n}",
  "Half {n}": "الشوط {n}",
  "Period {n}": "الفترة {n}",
  "{part} has ended": "نهاية {part}",
  "Inning {n}": "الشوط {n}",
  "Round {n}": "الجولة {n}",
  "Place {n}": "المركز {n}",
  "{n} cm": "{n} سم",
  "{n} kg": "{n} كجم",

  // the list of sources
  "up to {n} GB": "لحد {n} GB",
  "Harbor checked every available source for {name} and none of them played. The most common reasons:":
    "جرّبنا كل المصادر المتاحة لـ {name} وما اشتغل ولا واحد. أشهر الأسباب:",
  "A debrid key (TorBox, Real-Debrid, etc.) is missing or expired.": "مفتاح الديبريد (TorBox أو Real-Debrid أو غيرها) ناقص أو منتهي.",
  "No stream addon is installed yet (Torrentio, MediaFusion, Comet).": "ما ركّبت إضافة مصادر (Torrentio أو MediaFusion أو Comet).",
  "This title is too new and no source has it cached yet.": "العمل جديد مرة وما جهز في أي مصدر.",
  "Last source wasn't actually cached on your debrid yet. Trying another.": "المصدر الأخير طلع مو جاهز في الديبريد. أجرّب غيره.",
  "Trying source {n}": "أجرّب المصدر {n}",
  "Your debrid service can't process this right now.": "خدمة الديبريد ما تقدر تجهّز هذا الحين.",
  "Stremio hits the same wall when this happens. Real-Debrid, TorBox, AllDebrid and Premiumize all have brief outages where they stop returning links. Wait a few minutes and try again, or check the service's status page.":
    "يصير نفس الشي مع Stremio. خدمات Real-Debrid وTorBox وAllDebrid وPremiumize توقف أحيانًا لفترة قصيرة. انتظر كم دقيقة وجرّب، أو شوف صفحة حالة الخدمة.",
  "Tried IDs": "المعرّفات اللي جرّبناها",
  "none made it through": "ولا واحد منها مرّ",
  "no sources returned anything": "ما رجع شي من أي مصدر",
  "Harbor blocks suspicious files and mismatched releases by default. For older shows and unusual titles this is sometimes too tight.":
    "Harbor يستبعد الملفات المشبوهة والنسخ اللي ما تطابق. مع الأعمال القديمة أو النادرة يكون هذا شديد شوي.",
  "No clean release has surfaced yet. This may be too new. Harbor's filters dropped everything that came back as wrong-movie noise.":
    "ما طلعت نسخة نظيفة إلى الآن، ويمكن العمل جديد. كل اللي رجع كان لأفلام ثانية فاستبعدناه.",
  "Show all sources": "اعرض كل المصادر",
  "Hide all sources": "أخفِ المصادر",
  "Create a custom filter": "سوّ فلتر خاص",
  "{name} only": "{name} بس",
  "Show {name} only": "اعرض {name} بس",
  "Show {name}": "اعرض {name}",
  "Harbor needs at least one streaming source before it can play {name}. Pick one of the options below to get set up.":
    "Harbor يحتاج مصدر واحد على الأقل عشان يشغّل {name}. اختر وحدة من هذي عشان نجهّزه.",
  "Install a stream addon (Torrentio, Comet, MediaFusion).": "ركّب إضافة مصادر (Torrentio أو Comet أو MediaFusion).",
  "Add a debrid key (TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link).":
    "أضف مفتاح ديبريد (TorBox أو Real-Debrid أو AllDebrid أو Premiumize أو Debrid-Link).",
  "This source isn't cached on your debrid, so Harbor would pull it directly from peers. It can take a moment to start and may buffer on low-seed torrents.":
    "هذا المصدر مو جاهز في الديبريد، فبنجيبه مباشرة من المشاركين. ممكن يتأخر شوي في البداية، ويقطّع إذا المشاركين قليل.",
  "{name} + {n} more": "{name} و{n} غيره",
  "sketchy files": "ملفات مشبوهة",
  "cam rips": "تصوير سينما",
  "tiny stubs": "ملفات صغيرة مرة",
  "year mismatch": "سنة ما تطابق",
  "wrong episode": "حلقة ثانية",
  "season packs": "مواسم كاملة",
  "scam metadata": "بيانات مزيفة",
  "dead torrents": "تورنت ميت",
  "trailers/extras": "إعلانات وإضافيات",
  "stub files": "ملفات فاضية",
  "wrong movie": "فلم ثاني",
  "In Theatres": "في السينما",
  "Theatrical Capture": "تصوير من السينما",
  "Telecine Print": "نسخة من شريط السينما",
  "Screener Copy": "نسخة المراجعين",
  "Disc Source": "من القرص الأصلي",
  "Web Release": "من منصات البث",
  "Couldn't play this stream ({code}).": "ما اشتغل هذا المصدر ({code}).",
  "plays via {name}": "يشتغل عن طريق {name}",
  "Cached on {name}": "جاهز على {name}",
  "Queued on {name}": "في الانتظار على {name}",
  "Sending to {name}": "أرسله إلى {name}",
  "Cache on {name}": "جهّزه على {name}",
  "Start streaming": "ابدأ التشغيل",
  "In {name}": "في {name}",
  "Loading more sources": "أحمّل مصادر زيادة",
  "size unknown": "الحجم غير معروف",
  "Each row's resolution badge is whatever the addon claimed. Some addons mislabel files: a 1080p or 4K tag on a brand-new theatrical release is often a CAM or TS rebadged. Harbor pushes obvious mismatches down the ranking, but if a top result looks suspicious, scroll the source list or pick the Theater Capture tier instead.":
    "الدقة المكتوبة على كل مصدر هي كلام الإضافة. بعض الإضافات تغلط: إذا الفلم لسا في السينما ومكتوب عليه 1080p أو 4K فغالبًا هو مصوّر من السينما. Harbor ينزّل الواضح منها، بس إذا شكّيت في أول نتيجة، شوف القائمة أو اختر «تصوير السينما».",

  // watching together
  "Bring friends to {place}": "جيب أصحابك إلى {place}",
  "{name} left the video": "{name} طلع من الفيديو",
  "{name} left the room": "{name} طلع من الغرفة",
  "{name} wants you here": "{name} يبيك معه هنا",
  "Live TV can't be synced in a watch party, so playing {name} will leave your party. Everyone else can keep watching together.":
    "البث المباشر ما يتزامن بين الأصحاب، فتشغيل {name} بيطلّعك من الجلسة. والباقين يكملون مع بعض.",
  "Leave & watch live": "اطلع وشاهد المباشر",
  "You'll stay in the room either way. Keep watching with the others, or step out of the player.":
    "بتبقى في الغرفة في الحالتين. كمّل مع الباقين، أو اطلع من المشغّل.",
  "You'll stay in the room either way. Keep watching alone, or step out of the player.":
    "بتبقى في الغرفة في الحالتين. كمّل لحالك، أو اطلع من المشغّل.",
  "Deploy": "انشر",

  // syncing with other sites
  "Syncing to AniList": "أزامن مع AniList",
  "Now watching on AniList": "تشاهده الحين في AniList",
  "Synced to AniList": "تزامن مع AniList",
  "AniList sync": "مزامنة AniList",
  "Syncing to MyAnimeList": "أزامن مع MyAnimeList",
  "Now watching on MyAnimeList": "تشاهده الحين في MyAnimeList",
  "Synced to MyAnimeList": "تزامن مع MyAnimeList",
  "MyAnimeList sync": "مزامنة MyAnimeList",

  // updates
  "Install & restart": "ركّب وأعد التشغيل",
  "Restart to update": "أعد التشغيل عشان يتحدّث",
  "Update ready": "التحديث جاهز",
  "Update ready to install": "التحديث جاهز للتركيب",
  "Installing update": "أركّب التحديث",
  "Downloading update": "أنزّل التحديث",
  "Update failed": "ما نجح التحديث",
  "Update available": "فيه تحديث جديد",
  "Download complete": "اكتمل التنزيل",
  "Fetching the latest build": "أجيب آخر إصدار",

  // the player
  "frames per second": "فريم في الثانية",
  "Auto-sync subtitles to the audio (experimental)": "ضبط توقيت الترجمة على الصوت تلقائيًا (تجريبي)",
  "Auto-sync subtitles": "ضبط توقيت الترجمة",
  "Show total length": "اعرض المدة كاملة",
  "Show time left": "اعرض الوقت الباقي",
  "Clip saved to Pictures/Harbor": "انحفظ المقطع في مجلد الصور/Harbor",
  "Clip saved to downloads": "انحفظ المقطع في التنزيلات",
  "Screenshot saved to Pictures/Harbor": "انحفظت اللقطة في مجلد الصور/Harbor",
  "Screenshot saved to downloads": "انحفظت اللقطة في التنزيلات",
  "GIF saved to Pictures/Harbor": "انحفظت صورة GIF في مجلد الصور/Harbor",
  "GIF saved to downloads": "انحفظت صورة GIF في التنزيلات",

  // playing on the television
  "Could not cast to {device}.": "ما قدرنا نعرض على {device}.",

  // files you add
  "Failed: {reason}": "ما نجح: {reason}",
  "{name} is over 100 MB.": "{name} أكبر من 100 MB.",
  "{name} is not an image or video.": "{name} مو صورة ولا فيديو.",
  "Icon must be under {max} KB. Yours is {size} KB.": "الأيقونة لازم تكون أقل من {max} KB. وحقتك {size} KB.",
  "large file ({n} KB)": "ملف كبير ({n} KB)",
  "very small ({w}×{h} px)": "صغيرة مرة ({w}×{h})",
  "very big ({w}×{h} px)": "كبيرة مرة ({w}×{h})",
  "That SVG is {size} (max 512 KB). Optimize it at svgomg or save it smaller and try again.":
    "حجم ملف SVG هو {size} والحد 512 KB. صغّره في svgomg وجرّب مرة ثانية.",
  "Animated GIFs are kept as-is to preserve animation, but this one is {size} and the cap is 2 MB. Try a shorter or lower-frame-rate version.":
    "صور GIF المتحركة نخليها مثل ما هي، بس هذي {size} والحد 2 MB. جرّب نسخة أقصر.",
  "That file is {size}. Source images need to be under 16 MB before resizing.": "حجم الملف {size}. الصورة لازم تكون أقل من 16 MB قبل التصغير.",
  "That font is {size} MB. Max is 4 MB.": "حجم الخط {size} MB، والحد 4 MB.",
  "Unsupported font type {ext}. Use TTF, OTF, WOFF, or WOFF2.": "نوع الخط {ext} غير مدعوم. استخدم TTF أو OTF أو WOFF أو WOFF2.",
  "Compressing…": "أصغّر الحجم…",
  "warming up…": "أجهّز القياس…",
  "Downloading…": "أنزّل…",
  "Submitting…": "أرسل…",

  // settings
  "Harbor is an independent, open-source desktop and web client. It is {no}, the maker of {stremio}, or with any company, addon author, or trademark holder referenced inside the app. Stremio, Cinemeta, OpenSubtitles, Real-Debrid, Premiumize, AllDebrid, TorBox, DebridLink, TMDB, Trakt, IMDb, Netflix, Disney+, and all other names, logos, and brand references are property of their respective owners and are used here only for compatibility and identification.":
    "Harbor برنامج مستقل ومفتوح المصدر لسطح المكتب والويب. وهو {no}، الشركة المطوّرة لـ {stremio}، ولا من أي شركة أو مطوّر إضافة أو صاحب علامة تجارية مذكورة داخل التطبيق. Stremio وCinemeta وOpenSubtitles وReal-Debrid وPremiumize وAllDebrid وTorBox وDebridLink وTMDB وTrakt وIMDb وNetflix وDisney+، وجميع الأسماء والشعارات والعلامات الأخرى ملك لأصحابها، وتُذكر هنا للتوافق والتعريف فقط.",
  "Harbor test message ({name}). If you can read this, your alerts are set up right.":
    "رسالة تجربة من Harbor ({name}). إذا تقرأ هذا، فالتنبيهات مضبوطة.",
  "This spot is getting crowded ({n} of {limit}). It may not fit on narrow screens.":
    "المكان زحمة ({n} من {limit}). ممكن ما تكفي الشاشات الضيقة.",
  "Streams over {n} Mbps will rank lower, even when cached.": "المصادر اللي فوق {n} Mbps بتنزل في الترتيب حتى لو جاهزة.",
  "Custom {n}": "خاص {n}",
  "{name} copy": "نسخة من {name}",
  "Copy {name}": "انسخ {name}",
  "Download {name}": "نزّل {name}",
  "Rename {name}": "غيّر اسم {name}",
  "by {name}": "من {name}",
  "{name} is empty. Start typing to restyle Harbor.": "{name} فاضي. ابدأ اكتب عشان تغيّر شكل Harbor.",
  "Line {line}, column {col}": "سطر {line}، عمود {col}",
  "Your relay is running an older version (v{version}). Redeploy to pick up the latest worker.":
    "المُرحّل حقك إصداره قديم (v{version}). انشره من جديد عشان يتحدّث.",
  "Relay reachable in {n} ms.": "المُرحّل شغّال، ورد خلال {n} ملي ثانية.",
  "Your changes to this theme aren't saved yet. They'll be lost if you leave now.":
    "تعديلاتك على هذا المظهر ما انحفظت، وبتروح لو طلعت الحين.",
  "I'm gonna make him an offer he can't refuse.": "سأقدّم له عرضًا لا يمكنه رفضه.",
};

export default sentences;
