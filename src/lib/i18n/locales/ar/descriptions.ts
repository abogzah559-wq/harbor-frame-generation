/** Longer descriptions kept in lists in the code: known addons, search examples, theme help. */
const descriptions: Record<string, string> = {
  // known addons
  "The default. Aggregates a dozen indexers and resolves through your debrid. Configure on torrentio.strem.fun for RD/TB/AD/PM/DL keys.":
    "الخيار الأساسي. يجمع أكثر من 12 مصدر ويشغّلها من الديبريد. اضبط مفاتيحك في torrentio.strem.fun.",
  "The cleaner Torrentio alternative. Faster cache checks, tighter formatting, RD + TB + AD support. Use configure page to set keys.":
    "بديل Torrentio المرتب. أسرع في معرفة الجاهز، ويدعم RD وTB وAD. حط مفاتيحك من صفحة الإعداد.",
  "Heavyweight aggregator with catalog browsing on top of streams. Every debrid, sports + live TV bolt-ons, deep template customization.":
    "مجمّع كبير فيه قوائم تتصفحها فوق المصادر. يدعم كل خدمات الديبريد والرياضة والبث المباشر، وتخصيصه واسع.",
  "Aggregator-of-aggregators. Combines Torrentio, Comet, MediaFusion, Easynews, Jackettio into one feed with a unified formatter.":
    "يجمع المجمّعات: Torrentio وComet وMediaFusion وEasynews وJackettio في قائمة وحدة وبشكل موحّد.",
  "Direct HTTP streams from scrapers. No torrents, no debrid needed. Quality varies by title but no setup tax.":
    "روابط مباشرة بدون تورنت ولا ديبريد. الجودة تختلف من عمل لعمل، وما يحتاج إعداد.",
  "Usenet via Easynews. No debrid, no peers. Costs money, but if you have it, nothing is faster.":
    "Usenet عن طريق Easynews. بدون ديبريد ولا مشاركين. مدفوع، بس إذا عندك اشتراك فما فيه أسرع منه.",
  "TPB feed run by the Torrentio author. Pairs naturally with a debrid for instant resolution.":
    "مصادر TPB من نفس مطوّر Torrentio. الأفضل مع الديبريد عشان تشتغل فورًا.",
  "Curated torrent database. Slimmer feed than Torrentio, less noise on popular releases.":
    "قاعدة تورنت مختارة. نتائجها أقل من Torrentio وأرتب للأعمال المشهورة.",
  "Hosted Jackett bridge with debrid resolution. Hits private trackers if you bring keys.":
    "جسر Jackett جاهز مع الديبريد. يوصل للمتتبعات الخاصة إذا عندك مفاتيحها.",
  "Peer-to-peer torrent streaming, no debrid. Direct-from-swarm playback. Lighter on the pipe but no caching guarantees.":
    "تورنت مباشر من المشاركين بدون ديبريد. خفيف، بس ما فيه ضمان إن الملف جاهز.",
  "HD-focused indexer, 2160p/1080p/720p only, pre-sorted by quality.": "مصدر للجودة العالية بس (2160p و1080p و720p)، ومرتب حسب الجودة.",
  "Searches what's already in your debrid cloud. Skips scraping when you've downloaded it before.":
    "يبحث في ملفاتك المحفوظة في الديبريد، فما يحتاج يدوّر على شي نزّلته من قبل.",
  "Multi-source HTTP stream scraper. Free alternative if you have no debrid and no patience for torrents.":
    "روابط مباشرة من أكثر من مصدر. بديل مجاني إذا ما عندك ديبريد وما تبي التورنت.",
  "Canonical anime catalog. Kitsu IDs, season splits, accurate episode mapping. Required if you watch anime in Stremio.":
    "المرجع الأساسي للأنمي. تقسيم المواسم وترقيم الحلقات فيه مضبوط. ضروري لمتابعي الأنمي في Stremio.",
  "Anime stream aggregator (subs + dubs). Hentai catalog gated separately. Pairs with Anime Kitsu for IDs.":
    "مجمّع مصادر أنمي (مترجم ومدبلج). قائمة الكبار مفصولة لحالها. يشتغل مع Anime Kitsu.",
  "Pulls lists from Trakt, MDBList, IMDb, Letterboxd into one merged catalog. Power-user list management.":
    "يجمع القوائم من Trakt وMDBList وIMDb وLetterboxd في مكان واحد. لمحبي القوائم.",
  "Pulls metadata from TMDB, TVDB, TVMaze, MAL, IMDb, Fanart.tv. Pick which source wins per type. Harbor's TMDB key gives you most of this natively.":
    "يجيب البيانات من TMDB وTVDB وTVMaze وMAL وIMDb وFanart.tv، وتختار المصدر الأول لكل نوع. مفتاح TMDB في Harbor يعطيك أغلب هذا.",
  "TMDB catalogs as a Stremio addon: Trending, In Theaters, by Genre. Useful if you don't want to hand Harbor your TMDB key.":
    "قوائم TMDB كإضافة: الرائج، وفي السينما، وحسب التصنيف. مفيدة إذا ما تبي تحط مفتاح TMDB في Harbor.",
  "Deeper TMDB discover queries. Decade rolls, niche genres, country-specific feeds.": "اكتشاف أعمق من TMDB: حسب العقد، والتصنيفات النادرة، والدول.",
  "Movies grouped by franchise (Marvel, Bond, Star Wars, Pixar). Click into a collection, get the whole set as a catalog.":
    "الأفلام مجمّعة في سلاسل (مارفل وبوند وحرب النجوم وبيكسار). افتح أي سلسلة وتلقى كل أفلامها.",
  "Per-service catalogs (Netflix, Disney+, HBO Max, Prime, Apple TV+). What's streaming where, by region. Harbor already does this with a TMDB key.":
    "قوائم لكل خدمة (Netflix وDisney+ وHBO Max وPrime وApple TV+) حسب دولتك. Harbor يسوي هذا أصلًا مع مفتاح TMDB.",
  "FlixPatrol Top 10 across Netflix, Disney+, Max, Prime. The actual chart, not Netflix's marketing tile.":
    "أفضل 10 من FlixPatrol على Netflix وDisney+ وMax وPrime. الترتيب الفعلي مو الدعائي.",
  "Adds a 'More like this' row to any movie or show detail page. TMDB-backed recommendations.":
    "يضيف صف «أعمال مشابهة» في صفحة أي فلم أو مسلسل، والترشيحات من TMDB.",
  "Native IMDb chart catalogs: Top 250 movies, Top 250 series, popular, most-anticipated.":
    "قوائم IMDb: أفضل 250 فلم، وأفضل 250 مسلسل، والأشهر، والأكثر انتظارًا.",
  "MCU catalog ordered by release + by viewing order (chronological, phase, in-canon). Niche but well-built.":
    "عالم مارفل مرتب حسب الإصدار أو حسب ترتيب الأحداث. متخصصة ومتقنة.",
  "DC Universe catalog. DCEU, animated, Elseworlds, sorted by release + viewing order. Same idea as the Marvel addon.":
    "عالم DC: الأفلام والأنميشن والقصص البديلة، مرتبة حسب الإصدار أو ترتيب المشاهدة.",
  "OpenSubtitles v3 with paid-account auth so you skip the daily download cap. Best general-purpose subtitle source.":
    "OpenSubtitles v3 مع حسابك المدفوع عشان ما يوقفك الحد اليومي. أفضل مصدر ترجمة عام.",
  "SubSource (formerly SubScene). Good for foreign-language and fansubs OpenSubtitles misses.":
    "SubSource (كان اسمه SubScene). زين للغات والترجمات اللي ما تلقاها في OpenSubtitles.",
  "SubDL aggregator. Strong third option after OpenSubtitles + SubSource for tough-to-find subs.":
    "ترجمات SubDL. خيار ثالث قوي بعد OpenSubtitles وSubSource للترجمات الصعبة.",
  "AI-translated subtitles when no human sub exists. Quality varies but covers gaps.": "ترجمة بالذكاء الاصطناعي إذا ما فيه ترجمة جاهزة. جودتها تختلف بس تسد النقص.",
  "Google-translate fallback subs. Trash-tier prose, but readable when nothing else exists.": "ترجمة Google للضرورة. ركيكة، بس تنقرأ إذا ما فيه غيرها.",
  "Whisper-AI-generated subs from the actual audio track. Slow first time, accurate. Configure with your own slug.":
    "ترجمة يطلّعها Whisper من صوت العمل نفسه. بطيئة أول مرة بس دقيقة. اضبطها برمزك.",
  "On-the-fly subtitle translator. Pipes any source through DeepL or Google to your language.": "يترجم أي ترجمة للغتك وأنت تشاهد، عن طريق DeepL أو Google.",
  "Two-way Trakt sync. Marks Stremio plays as Trakt scrobbles, pulls your watchlist + history back as catalogs.":
    "مزامنة مع Trakt في الاتجاهين. يسجّل مشاهداتك هناك، ويرجّع لك قائمتك وسجلك كقوائم.",
  "Shows IMDb, RT, MC, Letterboxd scores as fake stream rows on the detail page. Faster than alt-tabbing.":
    "يعرض تقييمات IMDb وRotten Tomatoes وMetacritic وLetterboxd بين المصادر في صفحة العمل.",
  "Rolls IMDb + RT + Metacritic + Letterboxd + TMDB into a single weighted score row.": "يجمع تقييمات IMDb وRotten Tomatoes وMetacritic وLetterboxd وTMDB في تقييم واحد.",
  "Adds trailers as a stream row. Plays them through your normal stream UI instead of a popup.": "يضيف الإعلانات بين المصادر، وتشتغل مثل أي مصدر بدل نافذة منفصلة.",
  "Watch parties + sync sessions inside Stremio. Lightweight, no account required.": "مشاهدة جماعية داخل Stremio. خفيفة وما تحتاج حساب.",
  "Natural-language search (\"sci-fi movies with twist endings under 2 hours\") via Gemini. Bring your own key.":
    "بحث بكلامك العادي («أفلام خيال علمي نهايتها مفاجئة وأقل من ساعتين») عن طريق Gemini. يحتاج مفتاحك.",
  "Free US live channels: local news, sports, entertainment, kids, documentaries, music, Latino. No subscription.":
    "قنوات أمريكية مباشرة ومجانية: أخبار ورياضة وترفيه وأطفال ووثائقيات وموسيقى. بدون اشتراك.",
  "European IPTV (IT + UK + FR by default). Cleaner than raw M3U dumps.": "قنوات أوروبية (إيطاليا وبريطانيا وفرنسا من البداية). أرتب من قوائم M3U الخام.",
  "Foreign-language by default. Configure for region.": "بلغة أجنبية من البداية. اضبطها حسب منطقتك.",
  "Generic M3U/EPG addon. Point it at any IPTV-Org or custom playlist URL. Self-config encouraged.": "إضافة عامة لقوائم M3U والدليل. عطها رابط أي قائمة واضبطها بنفسك.",
  "PPV + live sports streams (NBA, NFL, soccer, UFC). Quality and uptime are sports-addon-typical (mid).":
    "بث مباريات مباشر (NBA وNFL وكرة القدم وUFC). الجودة والثبات متوسطة مثل باقي إضافات الرياضة.",
  "Adult tube aggregator. Catalog + stream + meta. Hidden from default home rails.": "محتوى للكبار. ما يظهر في الصفحة الرئيسية من البداية.",
  "18+ only.": "للكبار فقط (+18).",
  "Alternative adult catalog. Smaller index than Porn Tube but different sources.": "بديل ثاني للكبار، أصغر ومصادره مختلفة.",

  // what you can ask the smart search
  "The one where they go to the beach.": "الحلقة اللي راحوا فيها البحر.",
  "The courtroom episode.": "حلقة المحكمة.",
  "When everyone gets snowed in.": "لما حبسهم الثلج كلهم.",
  "The one with the talent show.": "اللي فيها مسابقة المواهب.",
  "Where the new kid shows up.": "لما وصل الولد الجديد.",
  "The musical episode.": "الحلقة الغنائية.",
  "The one that ends on a cliffhanger.": "اللي نهايتها معلّقة.",
  "the movie where a hitman spares a kid": "فلم قاتل مأجور يرحم ولد",
  "a show like Severance but funnier": "مسلسل مثل Severance بس أخف دم",
  "the south park episode with kanye west": "حلقة ساوث بارك اللي فيها كانييه ويست",
  "underrated 90s sci-fi thrillers": "إثارة وخيال علمي من التسعينيات ما أخذت حقها",
  "feel-good anime for a rainy day": "أنمي لطيف ليوم ممطر",
  "movies with a twist you never see coming": "أفلام نهايتها ما تتوقعها أبدًا",
  "the one where they rob a casino": "اللي يسرقون فيه الكازينو",
  "slow-burn mysteries set in small towns": "غموض على نار هادية في قرية صغيرة",
  "Describe the episode.": "وصف الحلقة:",

  // Anime4K modes
  "Restore + upscale. The best all-rounder for most anime.": "ترميم ورفع دقة. الأنسب لأغلب الأنمي.",
  "Softer restore. Kinder to compressed or noisy sources.": "ترميم أنعم. أفضل للمصادر المضغوطة أو المشوشة.",
  "Denoise + upscale. Lightest, cleanest on already-sharp video.": "إزالة تشويش ورفع دقة. الأخف، والأنظف مع الفيديو الواضح.",
  "Double restore. Sharpest detail, for high-quality sources.": "ترميم مضاعف. أوضح تفاصيل، للمصادر عالية الجودة.",
  "Double soft restore. For heavy compression artifacts.": "ترميم ناعم مضاعف. للفيديو المضغوط كثير.",
  "Denoise then restore. Balanced cleanup and detail.": "إزالة تشويش ثم ترميم. توازن بين النظافة والتفاصيل.",

  // Letterboxd rows
  "Letterboxd Watchlist": "قائمة المشاهدة في Letterboxd",
  "Recent Diary": "آخر اليوميات",
  "Friends' Activity": "نشاط الأصدقاء",
  "Top 250 Narrative Features": "أفضل 250 فلم روائي",
  "{name}'s Watchlist": "قائمة مشاهدة {name}",
  "{name}'s Recent Diary": "آخر يوميات {name}",
  "{name}'s Liked Films": "أفلام أعجبت {name}",
  "{name}'s Friends Activity": "نشاط أصدقاء {name}",
  "Recommended for {name}": "ترشيحات لـ {name}",

  // daily rows
  "Award Winning": "أعمال فازت بجوائز",
  "Best Picture winners": "الفائزة بأفضل فيلم",
  "Critically acclaimed, all time": "الأعلى عند النقاد على مر السنين",
  "Documentaries Worth Your Night": "وثائقيات تستاهل سهرتك",
  "Highly rated, real life": "تقييمها عالي ومن الواقع",
  "Recently Released": "نزلت قريب",
  "Last 90 days": "آخر 90 يوم",
  "From the region": "من المنطقة",
  "Fresh on TV": "جديد التلفزيون",
  "Critically acclaimed TV": "مسلسلات مدحها النقاد",
  "Hidden Gem": "جوهرة مخفية",
  "Acclaimed": "مدحه النقاد",
  "Cult Classic": "كلاسيكي له جمهوره",
  "A standout this week.": "من أبرز أعمال هذا الأسبوع.",

  // rows of a genre, a studio, a network or a language
  "What people watched most": "اللي شافه الناس أكثر",
  "Critics + audiences": "النقاد والجمهور",
  "Loved, just not loud about it": "محبوبة بدون ضجة",
  "Time well spent": "وقتك ما يضيع فيها",
  "Last few years": "آخر كم سنة",
  "Critic and audience favorites": "مفضلات النقاد والجمهور",
  "Fresh from the studio": "جديد الاستوديو",
  "Loved, just quieter": "محبوبة بهدوء",
  "Acclaimed across critics and audiences": "مدحها النقاد والجمهور",
  "Smaller releases worth surfacing": "أعمال أصغر تستاهل",
  "Network's best": "أفضل ما عند الشبكة",
  "What's new on the network": "الجديد على الشبكة",
  "What's hot right now": "الرائج الحين",
  "All-time bests": "الأفضل على مر السنين",
  "Last 5 years": "آخر 5 سنوات",
  "True stories": "قصص حقيقية",
  "Defining moments": "لحظات لا تُنسى",
  "Millennium picks": "مختارات الألفية",
  "VHS-era classics": "كلاسيكيات أيام الفيديو",
  "Golden-era cuts": "من العصر الذهبي",
  "New Hollywood": "هوليوود الجديدة",
  "Golden Years": "السنين الذهبية",
  "Classic Hollywood": "هوليوود الكلاسيكية",
  "The originals": "البدايات",
  "Quiet favorites": "مفضلات بهدوء",
  "Beyond Hollywood": "خارج هوليوود",
  "From Japan": "من اليابان",
  "From Korea": "من كوريا",
  "{genre} Movies before 1950": "أفلام {genre} قبل 1950",
  "{genre} Series before 1950": "مسلسلات {genre} قبل 1950",
  "Hidden {genre} Movie Gems": "أفلام {genre} ما أخذت حقها",
  "Hidden {genre} Series Gems": "مسلسلات {genre} ما أخذت حقها",
  "International {genre} Movies": "أفلام {genre} من حول العالم",
  "International {genre} Series": "مسلسلات {genre} من حول العالم",
  "Japanese {genre} Movies": "أفلام {genre} يابانية",
  "Japanese {genre} Series": "مسلسلات {genre} يابانية",
  "Korean {genre} Movies": "أفلام {genre} كورية",
  "Korean {genre} Series": "مسلسلات {genre} كورية",
  "Most watched right now": "الأكثر مشاهدة الحين",
  "Acclaimed shows": "مسلسلات مدحها النقاد",
  "Fresh releases": "نزلت قريب",
  "Just premiered": "انعرضت قريب",
  "By the decade": "حسب العقد",
  "Loved, lesser known": "محبوبة وقليل يعرفها",

  // order of episodes
  "DVD Order": "ترتيب DVD",
  "Absolute Order": "الترتيب المتسلسل",
  "Alternate Order": "ترتيب بديل",
  "Regional Order": "ترتيب المنطقة",
  "Currently Airing": "يُعرض حاليًا",
  "Finished Airing": "انتهى عرضه",
  "Unreleased": "لسا ما نزل",

  // the best people
  "Top 100 Actor": "ضمن أفضل 100 ممثل",
  "Top 100 Director": "ضمن أفضل 100 مخرج",
  "Top 100 Producer": "ضمن أفضل 100 منتج",
  "Top 100 Writer": "ضمن أفضل 100 كاتب",

  // quality of a source
  "Standard Definition": "دقة عادية",
  "Standard Def": "دقة عادية",
  "Cam": "تصوير سينما",
  "Cam Recording": "تصوير سينما",
  "HD Cam": "تصوير سينما بدقة أعلى",
  "Telesync": "تصوير سينما بصوت أفضل",
  "HD Telesync": "تصوير سينما بصوت ودقة أفضل",
  "Telecine": "نسخة من شريط السينما",
  "Screener": "نسخة المراجعين",
  "Workprint": "نسخة قبل المونتاج النهائي",
  "Extended Cut": "نسخة أطول",
  "Remastered": "نسخة محسّنة",
  "Repack": "نسخة مُصلحة",
  "Open Matte": "صورة كاملة بدون قص",
  "Stereo": "ستيريو",
  "Mono": "صوت أحادي",
  "Theater Capture": "تصوير سينما",
  "No Label": "الجودة غير مكتوبة",
  "Unverified": "الجودة غير مؤكدة",
  "Direct stream": "رابط مباشر",
  "Uncategorized": "بدون تصنيف",

  // lengths of time
  "15 min": "15 دقيقة",
  "30 min": "30 دقيقة",
  "45 min": "45 دقيقة",
  "1 min": "دقيقة",
  "1.5 min": "دقيقة ونص",
  "2 min": "دقيقتين",
  "1 hour": "ساعة",
  "1½ hr": "ساعة ونص",
  "2 hr": "ساعتين",
  "3 hr": "3 ساعات",
  "2 hours": "ساعتين",
  "3 hours": "3 ساعات",
  "4 hours": "4 ساعات",
  "6 hours": "6 ساعات",

  // settings
  "Never": "أبدًا",
  "App": "البرنامج",
  "Viewport": "حجم النافذة",
  "Locale": "اللغة",
  "signed in": "مسجّل الدخول",
  "Cover": "الغلاف",
  "Screenshots": "لقطات",
  "love": "حب",
  "Imported theme": "مظهر مستورد",
  "Imported Base16 palette": "ألوان مستوردة من Base16",
  "Keep this file safe and offline. Cloudflare shows API tokens only once at creation. Without this token, Harbor cannot stop, redeploy, or update this relay through its UI.":
    "احفظ هذا الملف في مكان آمن. Cloudflare يعرض الرمز مرة وحدة وقت إنشائه، وبدونه ما يقدر Harbor يوقف المُرحّل أو ينشره من جديد أو يحدّثه.",

  // help inside the theme studio
  "In-cinema chip on hero + detail.": "شارة «في السينما» في الواجهة وصفحة العمل.",
  "Together chat bubble. Floating bottom-right.": "فقاعة محادثة المشاهدة الجماعية، عائمة في الزاوية.",
  "Together status pill. Top bar / floating dock.": "شارة حالة المشاهدة الجماعية في الشريط العلوي أو العائم.",
  "Override to change blur amount or tint.": "عدّلها عشان تغيّر قوة الضباب أو لونه.",
  "The floating dock container (Floating dock layout).": "حاوية الشريط العائم (في التخطيط العائم).",
  "Cards that opt into the glass treatment.": "البطاقات اللي تستخدم شكل الزجاج.",
  "Active only when data-theme-card is glass.": "تشتغل بس إذا data-theme-card قيمته glass.",
  "Modal bodies (auth, profile picker, together, etc.).": "محتوى النوافذ (الدخول، الملفات الشخصية، المشاهدة الجماعية، وغيرها).",
  "The video player root. Player surfaces scope to this.": "أصل المشغّل، وكل أجزاء المشغّل داخله.",
  "Nav buttons in builder-generated custom chrome.": "أزرار التنقل في الواجهة اللي يبنيها المنشئ.",
  "Gets [data-active] on the current view. Style the active item.": "ياخذ [data-active] في الصفحة الحالية، فتقدر تنسّق العنصر النشط.",
  "Window-drag areas. Keep one if you replace the title bar.": "مناطق سحب النافذة. خلّ وحدة منها إذا غيّرت شريط العنوان.",
  "The scrolling content area. Add padding for custom chrome.": "منطقة المحتوى. زد لها هامش إذا سويت واجهة خاصة.",
  "Search + profile cluster (when applicable).": "مجموعة البحث والملف الشخصي (إن وُجدت).",
  "Back button for detail / picker pages.": "زر الرجوع في صفحة العمل واختيار المصدر.",
  "Live presence overlays.": "طبقات الحضور المباشر.",
  "Your @html, only while the studio is open.": "كود @html حقك، وقت فتح الاستوديو بس.",
  "Pointer-events: none by default in the live app.": "في التطبيق نفسه pointer-events قيمتها none من البداية.",
  "The studio dock.": "شريط الاستوديو.",
  "This window.": "هذي النافذة.",
  "The expanded code editor.": "محرر الكود المكبّر.",
  "Live TV enters or exits immersive mode.": "البث المباشر دخل أو طلع من ملء الشاشة.",
  "View change. Reset rail scrollers.": "تغيّرت الصفحة. ترجع الصفوف لبدايتها.",
  "View change. Scroll main to the top.": "تغيّرت الصفحة. يرجع المحتوى لأعلى.",
  "The active-theme banner asks to open the color editor.": "شريط المظهر الحالي طلب فتح محرر الألوان.",
  "An application-level error surfaced.": "ظهر خطأ على مستوى التطبيق.",
  "Recolor an accent-flavored badge without touching the global accent.": "غيّر لون شارة وحدة بدون ما تلمس اللون الأساسي.",
  "Fires only when the theme picks the Custom card style.": "يشتغل بس إذا المظهر يستخدم شكل البطاقة الخاص.",
  "Set layout to Custom. Your HTML becomes the chrome, wired with window.harbor.navigate().":
    "خلّ التخطيط «خاص»، ويصير HTML حقك هو الواجهة، مربوط بـ window.harbor.navigate().",
  "Builder-generated nav buttons get data-active on the current view automatically.": "أزرار التنقل من المنشئ تاخذ data-active في الصفحة الحالية لحالها.",
  "Token references mean the watermark adapts to your palette.": "لأنها تستخدم متغيرات الألوان، العلامة تتغير مع ألوانك.",
  "Harbor dispatches lifecycle events on window. Listen from your theme JS.": "Harbor يرسل أحداثه على window، وتقدر تسمعها من JS في مظهرك.",
};

export default descriptions;
