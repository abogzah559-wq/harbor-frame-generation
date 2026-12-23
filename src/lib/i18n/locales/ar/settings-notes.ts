/** Settings: notes about one setting overriding another, and the rows around them. */
const settingsNotes: Record<string, string> = {
  // decoding, smoothness, HDR
  "SVP is on and picks its own decoding mode, so this choice has no effect. Turn off SVP in Anime to use it.":
    "SVP شغّال ويختار طريقة فك الفيديو بنفسه، فاختيارك هنا ما له أثر. طفّ SVP من قسم الأنمي عشان ترجع تستخدمه.",
  "SVP picks its own decoding mode for the content it smooths. This choice applies to everything else.":
    "SVP يختار طريقة فك الفيديو بنفسه للمحتوى اللي ينعّمه. اختيارك هنا يمشي على الباقي.",
  "While Boost generates frames, Harbor uses a copy mode it can read, then goes back to your choice.":
    "وقت ما يولّد Boost الفريمات، هاربور يستخدم وضع النسخ لأنه يحتاجه، وبعدها يرجع لاختيارك.",
  "When you turn on frame generation from Boost in the player, it takes care of smoothness and this adds nothing.":
    "إذا شغّلت توليد الفريمات من Boost داخل المشغّل، هو اللي يتولى السلاسة وهذا الخيار ما يضيف شي.",
  "Off while SVP is on: both work on the same picture. Turn off SVP in Anime to use it.":
    "متوقف ما دام SVP شغّال، لأن الاثنين يشتغلون على نفس الصورة. طفّ SVP من قسم الأنمي عشان تستخدمه.",
  "It needs the graphics card to decode the video, and Hardware acceleration is set to the CPU.":
    "يحتاج كرت الشاشة يفك الفيديو، وأنت مخلّي «تسريع الأجهزة» على المعالج.",
  "Don't turn on frame generation from Boost while SVP is on. Both would generate frames, which is heavy and looks worse.":
    "لا تشغّل توليد الفريمات من Boost و SVP شغّال: الاثنين بيولّدون فريمات، فيثقل الجهاز وتسوء الصورة.",
  "While Boost generates frames, RTX HDR waits, then comes back when you turn Boost off.":
    "وقت ما يولّد Boost الفريمات، RTX HDR ينتظر، ويرجع أول ما تطفّي Boost.",
  "“Smooth on weak PCs” is chosen in Video, so Anime4K runs its light version until you change that.":
    "مختار «سلس على الأجهزة الضعيفة» في الفيديو، فـ Anime4K يشتغل بنسخته الخفيفة لين تغيّره.",

  // Anime4K
  "Films and series that aren't anime keep their own look. Off runs it on everything you watch.":
    "الأفلام والمسلسلات العادية تبقى على شكلها. إذا طفّيته يشتغل على كل اللي تشوفه.",
  "Mode A": "الوضع A",
  "Mode B": "الوضع B",
  "Mode C": "الوضع C",
  "Mode A+A": "الوضع A+A",
  "Mode B+B": "الوضع B+B",
  "Mode C+A": "الوضع C+A",
  "Restore + upscale. The best all-rounder for most anime.": "ترميم مع رفع الدقة. الأنسب لأغلب الأنمي.",
  "Softer restore. Kinder to compressed or noisy sources.": "ترميم أنعم. ألطف مع المصادر المضغوطة أو المشوّشة.",
  "Denoise + upscale. Lightest, cleanest on already-sharp video.":
    "إزالة تشويش مع رفع الدقة. الأخف والأنظف إذا كان الفيديو واضح من الأساس.",
  "Double restore. Sharpest detail, for high-quality sources.": "ترميم مرتين. أوضح تفاصيل، للمصادر العالية الجودة.",
  "Double soft restore. For heavy compression artifacts.": "ترميم ناعم مرتين. للفيديو المضغوط بقوة.",
  "Denoise then restore. Balanced cleanup and detail.": "إزالة تشويش ثم ترميم. توازن بين النظافة والتفاصيل.",

  // torrents and rows that wait for another switch
  "Your streaming server still plays torrents. This only stops this PC from doing it.":
    "خادم البث حقك يظل يشغّل التورنت. هذا يمنع جهازك هذا بس.",
  "Direct torrent streaming is off, so there is nothing to confirm. Turn it on above to use this.":
    "بث التورنت المباشر مطفّي، فما فيه شي نأكّده. شغّله من فوق عشان تستخدم هذا.",
  "“Keep cached files for” is off, so every file already goes when you leave the player.":
    "«احتفظ بالملفات المؤقتة لمدة» مطفّي، فكل ملف ينحذف أصلًا أول ما تطلع من المشغّل.",
  "Turn on “Show Simkl rails on Home” above first.": "شغّل «اعرض صفوف Simkl في الرئيسية» من فوق أول.",

  // languages of sources
  "Hides sources that name a language other than yours. The ones that don't say, and multi-audio ones, stay. If nothing is left, all of them show.":
    "يخفي المصادر المكتوب فيها لغة غير لغاتك. اللي ما كتبت لغتها، واللي فيها أكثر من صوت، تبقى. وإذا ما بقي شي، تظهر كلها.",

  // automatic subtitles
  "Keep them when the player shrinks into the small floating window. Off hides them there only.":
    "تبقى الترجمة لما يصغر المشغّل في النافذة العايمة. إذا طفّيته تختفي هناك بس.",
  "Arabic is always first. The other languages are used when a title has no Arabic subtitle.":
    "العربية دايمًا أول لغة. اللغات الثانية تُستخدم إذا ما فيه ترجمة عربية.",
  "Subtitles always start on in this Arabic edition. Turn them off in the player and Harbor remembers it for that title.":
    "الترجمة تبدأ شغّالة دايمًا في هذي النسخة العربية. طفّها من المشغّل وهاربور يتذكر اختيارك لذاك العمل.",
  "Always on in this Arabic edition, so the Arabic subtitle shows as soon as it arrives.":
    "شغّال دايمًا في هذي النسخة العربية، عشان تطلع الترجمة العربية أول ما توصل.",
  "Language comes first: an Arabic subtitle still wins over an embedded one in another language.":
    "اللغة أهم: الترجمة العربية تتقدّم على المدمجة إذا كانت بلغة ثانية.",
  "Language comes first: an Arabic subtitle still wins over an embedded one in another language. When the audio is in your language, the option below decides.":
    "اللغة أهم: الترجمة العربية تتقدّم على المدمجة إذا كانت بلغة ثانية. وإذا كان الصوت بلغتك، الخيار اللي تحت هو اللي يقرر.",
  "Comes before the embedded option above when the audio is in your language.":
    "يتقدّم على خيار الترجمة المدمجة اللي فوق إذا كان الصوت بلغتك.",
  "What you pick there replaces the automatic options above. Episodes that start on their own still use them.":
    "اختيارك هناك يحل محل الخيارات التلقائية اللي فوق. والحلقات اللي تبدأ لوحدها تظل تمشي عليها.",
  "When a title has no Arabic subtitle, one is translated as soon as playback starts: with Gemini when there is a key, else with Google.":
    "إذا العمل ما فيه ترجمة عربية، نترجمها أول ما يبدأ التشغيل: بـ Gemini إذا فيه مفتاح، وبدونه بـ Google.",

  "+{n} more, search to find yours": "و{n} غيرها، ابحث عن لغتك",

  // dialogs opened from settings
  "Picture (adjustments & aspect)": "الصورة (التعديلات والأبعاد)",
  "HDR to SDR toggle": "تحويل HDR إلى SDR",
  "Window buttons (minimize, maximize, close)": "أزرار النافذة (تصغير وتكبير وإغلاق)",
  "Surfaces": "الأسطح",
  "Lines": "الخطوط الفاصلة",
  "Accents": "الألوان المميزة",
  "Create": "إنشاء",
  "Sample Movie Title": "عنوان فلم للتجربة",
  "Sample Channel": "قناة للتجربة",
  "Season 1 · Episode 3": "الموسم 1 · الحلقة 3",

  // region
  "Put {language} first?": "نخلي {language} أول لغة؟",
  "Sets it as the first language for streams and audio. The interface, titles and first subtitle language stay Arabic.":
    "تصير أول لغة لمصادر البث والصوت. الواجهة والعناوين وأول لغة للترجمة تبقى عربية.",

  // shortcuts
  "Same key as “{other}”, so only one of them works. Change one.":
    "نفس زر «{other}»، فواحد منهم بس يشتغل. غيّر زر واحد منهم.",
  "{n}s": "{n} ث",
  "Interface": "الواجهة",
  "Make Harbor's interface larger.": "يكبّر واجهة هاربور.",
  "Make Harbor's interface smaller.": "يصغّر واجهة هاربور.",
  "Restore Harbor's interface scale to 100%.": "يرجّع حجم الواجهة إلى 100%.",
  "Pop the video into a small always-on-top window, or restore it.":
    "يطلّع الفيديو في نافذة صغيرة فوق كل النوافذ، أو يرجّعه.",
  "Save the last 30 seconds as a video clip with audio, choosing subtitles on or off. Saves to Pictures/Harbor.":
    "يحفظ آخر 30 ثانية كمقطع فيديو بالصوت، وتختار بالترجمة أو بدونها. ينحفظ في مجلد الصور/Harbor.",
  "Turn Anime4K upscaling on (auto) or off. Only active when shaders are available.":
    "يشغّل تحسين Anime4K (تلقائي) أو يطفّيه. يشتغل إذا كانت المظلّلات موجودة.",
  "Turn Anime4K upscaling on. Only active when shaders are available.":
    "يشغّل تحسين Anime4K. يشتغل إذا كانت المظلّلات موجودة.",
  "Turn Anime4K upscaling off.": "يطفّي تحسين Anime4K.",

  // help sentences split by a link or a code sample
  "Get yours at": "تلقاه في",
  "Free at": "مجاني من",
  "Paid plan at": "باشتراك مدفوع من",
  "Adds an \"Ask AI\" button to search, so you can type things like":
    "يضيف زر «اسأل الذكاء» في البحث، فتقدر تكتب مثل",
  ". Get a key at": ". تاخذ المفتاح من",
  ". It only runs when you tap that button, so it never costs anything unless you ask.":
    ". ما يشتغل إلا إذا ضغطت الزر، فما يكلّفك شي من نفسه.",
  ". Groq runs open-source models on its LPU hardware with a generous free tier — every model listed below runs on the free tier.":
    ". Groq يشغّل نماذج مفتوحة المصدر على أجهزته بحد مجاني كريم، وكل النماذج اللي تحت تشتغل على الحد المجاني.",
  "Highly recommended. This is what gives you the full Harbor experience: Popular, Trending, In Theaters, and per-service rails. Free at":
    "ننصح فيه بقوة. هو اللي يعطيك هاربور كامل: الرائج والشائع والمعروض في السينما وصفوف كل خدمة. مجاني من",
  "Powers the Identify-song button in the player. Get a token at":
    "يشغّل زر التعرّف على الأغنية في المشغّل. تاخذ الرمز من",
  "Leave empty to use your RPDB key above. Or paste": "خلّه فاضي عشان يستخدم مفتاح RPDB اللي فوق. أو الصق",
  "), a bare RPDB-compatible server (your RPDB key is still sent), or a full URL template using":
    ")، أو عنوان خادم متوافق مع RPDB (مفتاح RPDB حقك ينرسل له)، أو قالب رابط كامل فيه",
  ". PostersPlus needs the template form, e.g.": ". خدمة PostersPlus تحتاج القالب، مثل",
  "Fills in where TMDB comes up empty (anime, older catalog). Free at":
    "يكمّل اللي ما يلقاه TMDB (الأنمي والأعمال القديمة). مجاني من",
  "Episode titles, alternate names, network info, and the arc/DVD/absolute orderings. Layered on TMDB so the better source wins per field. Free for personal use at":
    "عناوين الحلقات والأسماء البديلة ومعلومات القناة وترتيب الآركات و DVD والترقيم المتسلسل. يشتغل مع TMDB وياخذ الأفضل من كل واحد. مجاني للاستخدام الشخصي من",
  ". Choose the \"Less than $50k per year\" tier.": ". اختر فئة \"Less than $50k per year\".",
  "Register a Trakt app at": "سجّل تطبيق Trakt من",
  "Installed via": "مركّب عن طريق",
  "PNG, JPG, WebP, GIF, MP4, WebM, MOV. Up to": "PNG أو JPG أو WebP أو GIF أو MP4 أو WebM أو MOV. بالكثير",
  "files, 100 MB each.": "ملفات، كل واحد 100 ميجا.",
  "Harbor opens 4 parallel HTTP streams to": "هاربور يفتح 4 اتصالات مع بعض إلى",
  "Processing": "جارٍ التجهيز",
  "Re-test": "أعد الاختبار",
  "e.g. karsten_runquist": "مثال: karsten_runquist",
  "1. Open Movies 2. Click The Substance 3. Press Play 4. ...":
    "1. أفتح الأفلام\n2. أضغط على الفلم\n3. أضغط تشغيل\n4. ...",
  "Harbor is an independent, open-source desktop and web client. It is":
    "هاربور تطبيق مستقل مفتوح المصدر لسطح المكتب والويب. وهو",
  "the maker of": "صاحبة",
  ", or with any company, addon author, or trademark holder referenced inside the app. \"Stremio\", \"Cinemeta\", \"OpenSubtitles\", \"Real-Debrid\", \"Premiumize\", \"AllDebrid\", \"TorBox\", \"DebridLink\", \"TMDB\", \"Trakt\", \"IMDb\", \"Netflix\", \"Disney+\", and all other names, logos, and brand references are property of their respective owners and are used here only for compatibility and identification.":
    "، ولا لأي شركة أو مطوّر إضافة أو صاحب علامة تجارية مذكورة داخل التطبيق. \"Stremio\" و\"Cinemeta\" و\"OpenSubtitles\" و\"Real-Debrid\" و\"Premiumize\" و\"AllDebrid\" و\"TorBox\" و\"DebridLink\" و\"TMDB\" و\"Trakt\" و\"IMDb\" و\"Netflix\" و\"Disney+\" وكل الأسماء والشعارات الثانية ملك لأصحابها، ومذكورة هنا للتوافق والتعريف بس.",
  "Harbor's original team has since stopped working on it. This edition, Harbor Frame Generation, keeps it going with Boost (frame generation, upscaling and a GPU budget in the player), automatic updates and continued fixes. It is made and maintained by 3zT. All credit for Harbor itself goes to its original team.":
    "فريق هاربور الأصلي وقّف العمل عليه. هذي النسخة، Harbor Frame Generation، تكمّل المشوار مع Boost (توليد الفريمات ورفع الدقة وضبط حمل كرت الشاشة داخل المشغّل) والتحديثات التلقائية والإصلاحات المستمرة. يصنعها ويطوّرها 3zT. والفضل في هاربور نفسه يرجع لفريقه الأصلي.",

  // the sentence in the subtitle preview
  "I'm gonna make him an offer he can't refuse.": "بقدّم له عرض ما يقدر يرفضه.",

  // region
  "Used for streaming availability and the Now Playing release window. Pick a country and Harbor can also add its audio and subtitle languages. The interface stays in Arabic.":
    "يحدد وش المتوفر في بلدك ومتى تنزل أفلام السينما. وإذا اخترت دولة، يقدر هاربور يضيف لغة الصوت والترجمة حقتها. الواجهة تبقى بالعربي.",

  // player layout
  "Elapsed and total": "المنقضي والمدة كاملة",
  "How much has played, then the full length: 00:23 and 1:35.": "كم مشى من الفيديو ثم مدته كاملة: 00:23 و 1:35.",
  "How much has played, then what is left: 00:23 and -1:12.": "كم مشى من الفيديو ثم كم باقي: 00:23 و -1:12.",
  "Just how much has played: 00:23.": "كم مشى من الفيديو بس: 00:23.",
  "Minus and plus buttons, 5% at a time.": "زر ناقص وزر زائد، كل ضغطة 5%.",

  // choices
  "5s": "5 ث",
  "10s": "10 ث",
  "15s": "15 ث",
  ", or": "، أو",
  "342px (small)": "342 بكسل (صغير)",
  "500px (recommended)": "500 بكسل (الأنسب)",
  "780px (large)": "780 بكسل (كبير)",
  "780px (small)": "780 بكسل (صغير)",
  "1280px (recommended)": "1280 بكسل (الأنسب)",
  "300px (small)": "300 بكسل (صغير)",
  "25 Mbps": "25 ميجابت",
  "50 Mbps": "50 ميجابت",
  "100 Mbps": "100 ميجابت",
  "300 Mbps": "300 ميجابت",
  "500 Mbps": "500 ميجابت",
  "1 Gbps": "1 جيجابت",
  "Stretch": "تمطيط",
  "Multiple": "متعدد",
  "Light": "خفيف",
  "live": "شغّال",
  "Edit": "تعديل",
  "Tight": "ضيّق",
  "Mid": "متوسط",
  "Wide": "عريض",
  "Share": "شارك",
  "Adding": "جارٍ الإضافة",
  "Template": "قالب",
  "Layout editor ·": "محرر التخطيط ·",
  "Slot is getting crowded (": "المكان بدأ يزدحم (",
  "). May overflow on narrow screens.": "). ممكن ما تكفي الشاشات الضيقة.",

  // themes and fonts
  "Harbor default": "هاربور الأصلي",
  "What ships out of the box.": "الشكل اللي يجي مع التطبيق.",
  "Cool grey-blue. Arctic and crisp.": "رمادي مزرق بارد وواضح.",
  "Purple accent, Indigo gradient, Narrow icon rail.": "لمسة بنفسجية وتدرّج نيلي وشريط أيقونات ضيّق.",
  "Charcoal chrome with a spice-orange accent. Bold and clean.": "فحمي مع لمسة برتقالية. قوي ومرتّب.",
  "Deep navy with a warm orange accent.": "كحلي غامق مع لمسة برتقالية دافية.",
  "Violet on graphite, bold accents. Easy on the eyes.": "بنفسجي على رمادي غامق، مريح للعين.",
  "Greens, low saturation.": "درجات أخضر هادية.",
  "Pure black. Clean.": "أسود صافي ومرتّب.",
  "Dark navy glass with one purple accent, rounded cards, and a soft shine sweep. Ported from Jellyfin's ElegantFin.":
    "زجاج كحلي غامق مع لمسة بنفسجية وبطاقات مدوّرة ولمعة خفيفة. منقول من ElegantFin حق Jellyfin.",
  "Layered near-black with one electric-blue accent, tight 5px corners, and heavy Inter. Ported from the Feishin player.":
    "طبقات قريبة من الأسود مع لمسة زرقاء قوية وزوايا حادة وخط Inter ثقيل. منقول من مشغّل Feishin.",
  "Liquid glass / Frutiger Aero. Top dock, glossy cards, bokeh sky.":
    "زجاج سائل بأسلوب Frutiger Aero. شريط فوق وبطاقات لامعة وسماء ضبابية.",
  "Floating icon dock. Crisp and light. Big targets, restrained chrome.":
    "شريط أيقونات عايم. واضح وخفيف، وأزراره كبيرة.",
  "Eggplant + champagne gold + serif. Old theatre, late night.":
    "بنفسجي غامق مع ذهبي وخط كلاسيكي. جو مسرح قديم آخر الليل.",
  "Royal": "ملكي",
  "Forest": "غابة",
  "Noir": "أسود",
  "Velvet": "مخملي",
  "Aurora": "شفق",
  "Browse all 11 themes. Apply with one click.": "تصفّح الـ 11 سمة كلها، وطبّق اللي يعجبك بضغطة.",
  "Default. Humanist serif, warm sans.": "الافتراضي. خط كلاسيكي مع خط بسيط دافي.",
  "Classic. Was Harbor's original pair.": "كلاسيكي. كان خط هاربور الأول.",
  "Clean modern. Sans across the board.": "حديث ومرتّب، بدون زوايد في كل النصوص.",
  "Editorial. Headline-strong display.": "أسلوب مجلات، عناوينه قوية.",
  "Technical. IBM's open family.": "تقني. عائلة IBM المفتوحة.",
  "Stremio's typeface. Geometric humanist sans.": "خط Stremio. هندسي وبسيط.",
  "Arabic serif from Thmanyah. Needs the free font installed on Windows.":
    "خط عربي من ثمانية. يحتاج تركّب الخط المجاني على ويندوز.",
  "Whatever your OS uses.": "الخط اللي يستخدمه جهازك.",
  "System UI": "خط النظام",
  "themes. Click Apply on any card to use it.": "سمة. اضغط «تطبيق» على أي بطاقة عشان تستخدمها.",
  "experimental 1:1 ports. Click to explore.": "سمات تجريبية منقولة طبق الأصل. اضغط وشوفها.",
  "downloads": "تنزيل",
  "downloads ·": "تنزيل ·",
  "· 0 downloads": "· 0 تنزيل",
  "new": "جديد",
  "is empty. Start typing to restyle Harbor.": "فاضي. ابدأ اكتب عشان تغيّر شكل هاربور.",
  "No icon (text only)": "بدون أيقونة (نص فقط)",
  "macOS-style bottom dock.": "شريط تحت بأسلوب macOS.",
  "Your changes to this theme aren't saved yet. They'll be lost if you leave now.":
    "تغييراتك على هذي السمة ما انحفظت. بتروح إذا طلعت الحين.",
  "For Application URL, type any address at all, like https://harbor.app or http://localhost. TMDB never visits it. The only thing you actually need is the API key.":
    "في خانة Application URL اكتب أي عنوان، مثل https://harbor.app أو http://localhost. موقع TMDB ما يفتحه أبدًا. كل اللي تحتاجه هو مفتاح API.",

  // languages
  "Portuguese (Brazil)": "البرتغالية (البرازيل)",
  "Indonesian": "الإندونيسية",
  "Greek": "اليونانية",
  "Telugu": "التيلوغوية",
  "Malayalam": "المالايالامية",
  "Kannada": "الكانادية",
  "Bengali": "البنغالية",
  "Marathi": "الماراثية",
  "Gujarati": "الغوجاراتية",
  "Punjabi": "البنجابية",
  "Urdu": "الأردية",
  "Odia": "الأودية",
  "Assamese": "الآسامية",
  "Nepali": "النيبالية",
  "Sinhala": "السنهالية",
  "Malay": "الملايو",
  "Filipino": "الفلبينية",
  "Burmese": "البورمية",
  "Khmer": "الخميرية",
  "Persian": "الفارسية",
  "Pashto": "البشتوية",
  "Kurdish": "الكردية",
  "Azerbaijani": "الأذربيجانية",
  "Georgian": "الجورجية",
  "Armenian": "الأرمنية",
  "Kazakh": "الكازاخية",
  "Uzbek": "الأوزبكية",
  "Bulgarian": "البلغارية",
  "Serbian": "الصربية",
  "Croatian": "الكرواتية",
  "Bosnian": "البوسنية",
  "Slovak": "السلوفاكية",
  "Slovenian": "السلوفينية",
  "Lithuanian": "الليتوانية",
  "Latvian": "اللاتفية",
  "Estonian": "الإستونية",
  "Icelandic": "الآيسلندية",
  "Irish": "الأيرلندية",
  "Catalan": "الكتالونية",
  "Basque": "الباسكية",
  "Galician": "الجاليكية",
  "Welsh": "الويلزية",
  "Maltese": "المالطية",
  "Albanian": "الألبانية",
  "Macedonian": "المقدونية",
  "Belarusian": "البيلاروسية",
  "Swahili": "السواحيلية",
  "Amharic": "الأمهرية",
  "Afrikaans": "الأفريكانية",
  "Hausa": "الهوسا",
  "Yoruba": "اليوروبا",
  "Igbo": "الإيغبو",
  "Zulu": "الزولو",

  // Filters of the source list
  "Filter": "فلتر",
  "Create a custom filter": "سوّ فلتر خاص فيك",
  "Reset": "إعادة ضبط",
  "{n}+ seeds": "{n}+ سيدرز",
  "up to {n} GB": "إلى {n} جيجا",

  // Days, months and how long ago
  "January": "يناير", "February": "فبراير", "March": "مارس", "April": "أبريل", "May": "مايو", "June": "يونيو",
  "July": "يوليو", "August": "أغسطس", "September": "سبتمبر", "October": "أكتوبر", "November": "نوفمبر", "December": "ديسمبر",
  "Sun": "الأحد", "Mon": "الاثنين", "Tue": "الثلاثاء", "Wed": "الأربعاء", "Thu": "الخميس", "Fri": "الجمعة", "Sat": "السبت",
  "{w}w ago": "قبل {w} أسبوع",
  "{mo}mo ago": "قبل {mo} شهر",
  "{y}y ago": "قبل {y} سنة",

  // Lists of the linked services, and the awards of a person
  "Couldn't reach Letterboxd. Try refreshing.": "ما قدرنا نوصل لـ Letterboxd. جرّب التحديث.",
  "Your Letterboxd watchlist is empty.": "قائمة مشاهدتك في Letterboxd فاضية.",
  "No items found in this section.": "ما فيه شيء في هذا القسم.",
  "Scroll awards left": "حرّك الجوائز يسار",
  "Scroll awards right": "حرّك الجوائز يمين",
  "{label} details": "تفاصيل {label}",
  "{n} win": "{n} فوز",
  "{n} nom": "{n} ترشيح",
  "{n} noms": "{n} ترشيح",
  "· {n} nom": "· {n} ترشيح",
  "· {n} noms": "· {n} ترشيح",
  "Create a folder by movie or series name": "كل فيلم أو مسلسل في مجلد باسمه",
  "Show time left": "أظهر الوقت المتبقي",
  "Show total length": "أظهر المدة الكاملة",
};

export default settingsNotes;
