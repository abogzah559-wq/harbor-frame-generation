/** Settings: notes about one setting overriding another, and the rows around them. */
const settingsNotes: Record<string, string> = {
  // decoding, smoothness, HDR
  "SVP is on and picks its own decoding mode, so this choice has no effect. Turn off SVP in Anime to use it.":
    "SVP مفعّل ويختار طريقة فك الفيديو بنفسه، فاختيارك هنا ليس له أثر. أطفئ SVP من قسم الأنمي لتعود إلى استخدامه.",
  "SVP picks its own decoding mode for the content it smooths. This choice applies to everything else.":
    "يختار SVP طريقة فك الفيديو بنفسه للمحتوى الذي ينعّمه. اختيارك هنا يسري على الباقي.",
  "While Boost generates frames, Harbor uses a copy mode it can read, then goes back to your choice.":
    "أثناء توليد الفريمات يستخدم هاربور وضع النسخ لأنه يحتاج إليه، ثم يعود إلى اختيارك.",
  "When you turn on frame generation from Boost in the player, it takes care of smoothness and this adds nothing.":
    "إذا شغّلت توليد الفريمات من المشغّل فهو يتولى سلاسة الحركة، ولا يضيف هذا الخيار شيئًا.",
  "Off while SVP is on: both work on the same picture. Turn off SVP in Anime to use it.":
    "متوقف ما دام SVP مفعّلًا، لأن الاثنين يعملان على الصورة نفسها. أطفئ SVP من قسم الأنمي لتستخدمه.",
  "It needs the graphics card to decode the video, and Hardware acceleration is set to the CPU.":
    "يحتاج إلى أن يفك كرت الشاشة الفيديو، و«تسريع كرت الشاشة» لديك على المعالج.",
  "Don't turn on frame generation from Boost while SVP is on. Both would generate frames, which is heavy and looks worse.":
    "لا تشغّل توليد الفريمات من المشغّل مع SVP: كلاهما يولّد فريمات، فيثقل الجهاز وتسوء الصورة.",
  "While Boost generates frames, RTX HDR waits, then comes back when you turn Boost off.": "يتوقف RTX HDR أثناء توليد الفريمات، ويعود عندما توقفه.",
  "“Smooth on weak PCs” is chosen in Video, so Anime4K runs its light version until you change that.":
    "«سلس على الأجهزة الضعيفة» مختار في الفيديو، فيعمل Anime4K بنسخته الخفيفة حتى تغيّره.",

  // Anime4K
  "Films and series that aren't anime keep their own look. Off runs it on everything you watch.":
    "الأفلام والمسلسلات العادية تبقى على شكلها. إذا أطفأته يعمل على كل ما تشاهده.",
  "Mode A": "الوضع A",
  "Mode B": "الوضع B",
  "Mode C": "الوضع C",
  "Mode A+A": "الوضع A+A",
  "Mode B+B": "الوضع B+B",
  "Mode C+A": "الوضع C+A",
  "Restore + upscale. The best all-rounder for most anime.": "ترميم مع رفع الدقة. الأنسب لأغلب الأنمي.",
  "Softer restore. Kinder to compressed or noisy sources.": "ترميم أنعم. ألطف مع المصادر المضغوطة أو المشوّشة.",
  "Denoise + upscale. Lightest, cleanest on already-sharp video.":
    "إزالة تشويش مع رفع الدقة. الأخف والأنظف إذا كان الفيديو واضحًا من الأساس.",
  "Double restore. Sharpest detail, for high-quality sources.": "ترميم مرتين. أوضح تفاصيل، للمصادر العالية الجودة.",
  "Double soft restore. For heavy compression artifacts.": "ترميم ناعم مرتين. للفيديو المضغوط بقوة.",
  "Denoise then restore. Balanced cleanup and detail.": "إزالة تشويش ثم ترميم. توازن بين النظافة والتفاصيل.",

  // torrents and rows that wait for another switch
  "Your streaming server still plays torrents. This only stops this PC from doing it.":
    "خادم البث لديك يظل يشغّل التورنت. هذا يمنع جهازك هذا فقط.",
  "Direct torrent streaming is off, so there is nothing to confirm. Turn it on above to use this.":
    "بث التورنت المباشر مطفأ، فلا يوجد ما نؤكّده. شغّله من الأعلى لتستخدم هذا.",
  "“Keep cached files for” is off, so every file already goes when you leave the player.":
    "«احتفظ بالملفات المؤقتة لمدة» مطفأ، فكل ملف يُحذف أصلًا فور خروجك من المشغّل.",
  "Turn on “Show Simkl rails on Home” above first.": "شغّل «اعرض صفوف Simkl في الرئيسية» من فوق أول.",

  // languages of sources
  "Hides sources that name a language other than yours. The ones that don't say, and multi-audio ones, stay. If nothing is left, all of them show.":
    "يخفي المصادر المكتوب فيها لغة غير لغاتك. تبقى التي لم تُكتب لغتها، والتي فيها أكثر من صوت. وإذا لم يبق شيء، تظهر كلها.",

  // automatic subtitles
  "Keep them when the player shrinks into the small floating window. Off hides them there only.":
    "تبقى الترجمة عندما يصغر المشغّل في النافذة العائمة. إذا أطفأته تختفي هناك فقط.",
  "Arabic is always first. The other languages are used when a title has no Arabic subtitle.":
    "العربية دائمًا أول لغة. تُستخدم اللغات الأخرى إذا لم توجد ترجمة عربية.",
  "Subtitles always start on in this Arabic edition. Turn them off in the player and Harbor remembers it for that title.":
    "تبدأ الترجمة مفعّلة دائمًا في هذه النسخة العربية. أطفئها من المشغّل ويتذكر هاربور اختيارك لذلك العمل.",
  "Always on in this Arabic edition, so the Arabic subtitle shows as soon as it arrives.":
    "مفعّل دائمًا في هذه النسخة العربية، لتظهر الترجمة العربية فور وصولها.",
  "Language comes first: an Arabic subtitle still wins over an embedded one in another language.":
    "اللغة أهم: الترجمة العربية تتقدّم على المدمجة إذا كانت بلغة أخرى.",
  "Language comes first: an Arabic subtitle still wins over an embedded one in another language. When the audio is in your language, the option below decides.":
    "اللغة أهم: تتقدّم الترجمة العربية على المدمجة إذا كانت بلغة أخرى. وإذا كان الصوت بلغتك، فالخيار أدناه هو الذي يقرر.",
  "Comes before the embedded option above when the audio is in your language.":
    "يتقدّم على خيار الترجمة المدمجة أعلاه إذا كان الصوت بلغتك.",
  "What you pick there replaces the automatic options above. Episodes that start on their own still use them.":
    "اختيارك هناك يحل محل الخيارات التلقائية أعلاه. والحلقات التي تبدأ وحدها تظل تتبعها.",
  "When a title has no Arabic subtitle, one is translated as soon as playback starts: with Gemini when there is a key, else with Google.":
    "إذا لم تكن للعمل ترجمة عربية، نترجمها فور بدء التشغيل: بـ Gemini إذا وُجد مفتاح، وبدونه بـ Google.",

  "+{n} more, search to find yours": "و{n} غيرها، ابحث عن لغتك",

  // dialogs opened from settings
  "Picture (adjustments & aspect)": "الصورة (التعديلات والأبعاد)",
  "HDR to SDR toggle": "تحويل HDR إلى SDR",
  "Window buttons (minimize, maximize, close)": "أزرار النافذة (تصغير وتكبير وإغلاق)",
  "Surfaces": "الأسطح",
  "Lines": "الخطوط الفاصلة",
  "Accents": "الألوان المميزة",
  "Create": "إنشاء",
  "Sample Movie Title": "عنوان فيلم للتجربة",
  "Sample Channel": "قناة للتجربة",
  "Season 1 · Episode 3": "الموسم 1 · الحلقة 3",

  // region
  "Put {language} first?": "هل نجعل {language} أول لغة؟",
  "Sets it as the first language for streams and audio. The interface, titles and first subtitle language stay Arabic.":
    "تصبح أول لغة لمصادر البث والصوت. الواجهة والعناوين وأول لغة للترجمة تبقى عربية.",

  // shortcuts
  "Same key as “{other}”, so only one of them works. Change one.":
    "نفس زر «{other}»، فواحد منهما فقط يعمل. غيّر أحدهما.",
  "{n}s": "{n} ث",
  "Interface": "الواجهة",
  "Make Harbor's interface larger.": "يكبّر واجهة هاربور.",
  "Make Harbor's interface smaller.": "يصغّر واجهة هاربور.",
  "Restore Harbor's interface scale to 100%.": "يرجّع حجم الواجهة إلى 100%.",
  "Pop the video into a small always-on-top window, or restore it.":
    "يعرض الفيديو في نافذة صغيرة فوق كل النوافذ، أو يعيده.",
  "Save the last 30 seconds as a video clip with audio, choosing subtitles on or off. Saves to Pictures/Harbor.":
    "يحفظ آخر 30 ثانية كمقطع فيديو بالصوت، وتختار بالترجمة أو بدونها. يُحفظ في مجلد الصور/Harbor.",
  "Turn Anime4K upscaling on (auto) or off. Only active when shaders are available.":
    "يشغّل تحسين Anime4K (تلقائي) أو يطفئه. يعمل إذا كانت المؤثرات موجودة.",
  "Turn Anime4K upscaling on. Only active when shaders are available.":
    "يشغّل تحسين Anime4K. يعمل إذا كانت المؤثرات موجودة.",
  "Turn Anime4K upscaling off.": "يطفئ تحسين Anime4K.",

  // help sentences split by a link or a code sample
  "Get yours at": "احصل عليه من",
  "Free at": "مجاني من",
  "Paid plan at": "باشتراك مدفوع من",
  "Adds an \"Ask AI\" button to search, so you can type things like":
    "يضيف زر «اسأل الذكاء الاصطناعي» في البحث، لتكتب مثلًا",
  ". Get a key at": ". احصل على المفتاح من",
  ". It only runs when you tap that button, so it never costs anything unless you ask.":
    ". لا يعمل إلا إذا ضغطت الزر، فلا يكلّفك شيئًا من نفسه.",
  ". Groq runs open-source models on its LPU hardware with a generous free tier — every model listed below runs on the free tier.":
    ". Groq يشغّل نماذج مفتوحة المصدر على أجهزته بحد مجاني كريم، وكل النماذج أدناه تعمل على الحد المجاني.",
  "Highly recommended. This is what gives you the full Harbor experience: Popular, Trending, In Theaters, and per-service rails. Free at":
    "ننصح به بشدة. هو الذي يعطيك هاربور كاملًا: الرائج والشائع والمعروض في السينما وصفوف كل خدمة. مجاني من",
  "Powers the Identify-song button in the player. Get a token at":
    "يشغّل زر التعرّف على الأغنية في المشغّل. احصل على الرمز من",
  "Leave empty to use your RPDB key above. Or paste": "اتركه فارغًا ليستخدم مفتاح RPDB أعلاه. أو الصق",
  "), a bare RPDB-compatible server (your RPDB key is still sent), or a full URL template using":
    ")، أو عنوان خادم متوافق مع RPDB (يُرسل إليه مفتاح RPDB لديك)، أو قالب رابط كامل فيه",
  ". PostersPlus needs the template form, e.g.": ". خدمة PostersPlus تحتاج القالب، مثل",
  "Fills in where TMDB comes up empty (anime, older catalog). Free at":
    "يكمّل ما لا يجده TMDB (الأنمي والأعمال القديمة). مجاني من",
  "Episode titles, alternate names, network info, and the arc/DVD/absolute orderings. Layered on TMDB so the better source wins per field. Free for personal use at":
    "عناوين الحلقات والأسماء البديلة ومعلومات القناة وترتيب الآركات وDVD والترقيم المتسلسل. يعمل مع TMDB ويأخذ الأفضل من كل منهما. مجاني للاستخدام الشخصي من",
  ". Choose the \"Less than $50k per year\" tier.": ". اختر فئة \"Less than $50k per year\".",
  "Installed via": "مثبّت عن طريق",
  "files, 100 MB each.": "ملفات، كل واحد 100 ميجا.",
  "Harbor opens 4 parallel HTTP streams to": "هاربور يفتح 4 اتصالات مع بعض إلى",
  "Processing": "جارٍ التجهيز",
  "Re-test": "أعد الاختبار",
  "e.g. karsten_runquist": "مثال: karsten_runquist",
  "1. Open Movies 2. Click The Substance 3. Press Play 4. ...":
    "1. افتح الأفلام\n2. اضغط على الفيلم\n3. اضغط تشغيل\n4. ...",
  "Harbor is an independent, open-source desktop and web client. It is":
    "هاربور تطبيق مستقل مفتوح المصدر لسطح المكتب والويب. وهو",
  "the maker of": "صاحبة",
  "Harbor's original team has since stopped working on it. This edition, Harbor Frame Generation, keeps it going with Boost (frame generation, upscaling and a GPU budget in the player), automatic updates and continued fixes. It is made and maintained by 3zT. All credit for Harbor itself goes to its original team.":
    "توقّف فريق هاربور الأصلي عن العمل عليه. هذه النسخة، Harbor Frame Generation، تكمل المشوار مع Boost (توليد الفريمات ورفع الدقة وضبط حمل كرت الشاشة داخل المشغّل) والتحديثات التلقائية والإصلاحات المستمرة. يصنعها ويطوّرها 3zT. والفضل في هاربور نفسه يعود إلى فريقه الأصلي.",

  // the sentence in the subtitle preview

  // region
  "Used for streaming availability and the Now Playing release window. Pick a country and Harbor can also add its audio and subtitle languages. The interface stays in Arabic.":
    "يحدد المتوفر في بلدك ومتى تصدر أفلام السينما. وإذا اخترت دولة، يستطيع هاربور إضافة لغة الصوت والترجمة الخاصة بها. تبقى الواجهة بالعربية.",

  // player layout
  "Elapsed and total": "المنقضي والمدة كاملة",
  "How much has played, then the full length: 00:23 and 1:35.": "ما مضى من الفيديو ثم مدته كاملة: 00:23 و 1:35.",
  "How much has played, then what is left: 00:23 and -1:12.": "ما مضى من الفيديو ثم ما بقي: 00:23 و ⁦-1:12⁩.",
  "Just how much has played: 00:23.": "ما مضى من الفيديو فقط: 00:23.",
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
  "live": "يعمل",
  "Edit": "تعديل",
  "Tight": "ضيّق",
  "Mid": "متوسط",
  "Wide": "عريض",
  "Share": "شارك",
  "Adding": "جارٍ الإضافة",
  "Template": "قالب",
  "Layout editor ·": "محرر التخطيط ·",
  "Slot is getting crowded (": "المكان بدأ يزدحم (",

  // themes and fonts
  "Harbor default": "هاربور الأصلي",
  "What ships out of the box.": "الشكل الذي يأتي مع التطبيق.",
  "Cool grey-blue. Arctic and crisp.": "رمادي مزرق بارد وواضح.",
  "Purple accent, Indigo gradient, Narrow icon rail.": "لمسة بنفسجية وتدرّج نيلي وشريط أيقونات ضيّق.",
  "Charcoal chrome with a spice-orange accent. Bold and clean.": "فحمي مع لمسة برتقالية. قوي ومرتّب.",
  "Deep navy with a warm orange accent.": "كحلي غامق مع لمسة برتقالية دافئة.",
  "Violet on graphite, bold accents. Easy on the eyes.": "بنفسجي على رمادي غامق، مريح للعين.",
  "Greens, low saturation.": "درجات خضراء هادئة.",
  "Pure black. Clean.": "أسود صافٍ ومرتّب.",
  "Dark navy glass with one purple accent, rounded cards, and a soft shine sweep. Ported from Jellyfin's ElegantFin.":
    "زجاج كحلي غامق مع لمسة بنفسجية وبطاقات مدوّرة ولمعة خفيفة. منقول من ElegantFin الخاص بـ Jellyfin.",
  "Layered near-black with one electric-blue accent, tight 5px corners, and heavy Inter. Ported from the Feishin player.":
    "طبقات قريبة من الأسود مع لمسة زرقاء قوية وزوايا حادة وخط Inter ثقيل. منقول من مشغّل Feishin.",
  "Liquid glass / Frutiger Aero. Top dock, glossy cards, bokeh sky.":
    "زجاج سائل بأسلوب Frutiger Aero. شريط فوق وبطاقات لامعة وسماء ضبابية.",
  "Floating icon dock. Crisp and light. Big targets, restrained chrome.":
    "شريط أيقونات عائم. واضح وخفيف، وأزراره كبيرة.",
  "Eggplant + champagne gold + serif. Old theatre, late night.":
    "بنفسجي غامق مع ذهبي وخط كلاسيكي. جو مسرح قديم آخر الليل.",
  "Royal": "ملكي",
  "Forest": "غابة",
  "Noir": "أسود",
  "Velvet": "مخملي",
  "Aurora": "شفق",
  "Humanist serif, warm sans.": "خط كلاسيكي مع خط بسيط دافئ.",
  "Classic. Was Harbor's original pair.": "كلاسيكي. كان خط هاربور الأول.",
  "Clean modern. Sans across the board.": "حديث ومرتّب، بدون زوائد في كل النصوص.",
  "Editorial. Headline-strong display.": "أسلوب مجلات، عناوينه قوية.",
  "Technical. IBM's open family.": "تقني. عائلة IBM المفتوحة.",
  "Stremio's typeface. Geometric humanist sans.": "خط Stremio. هندسي وبسيط.",
  "The font of Harbor. Arabic and Latin, for every text.": "خط هاربور الأساسي، للعربية والإنجليزية وفي كل النصوص.",
  "Whatever your OS uses.": "الخط الذي يستخدمه جهازك.",
  "System UI": "خط النظام",
  "themes. Click Apply on any card to use it.": "ثيم. اضغط «تطبيق» على أي بطاقة لتستخدمه.",
  "downloads": "تنزيل",
  "downloads ·": "تنزيل ·",
  "· 0 downloads": "· 0 تنزيل",
  "new": "جديد",
  "is empty. Start typing to restyle Harbor.": "فارغ. ابدأ الكتابة لتغيّر شكل هاربور.",
  "No icon (text only)": "بدون أيقونة (نص فقط)",
  "macOS-style bottom dock.": "شريط تحت بأسلوب macOS.",
  "For Application URL, type any address at all, like https://harbor.app or http://localhost. TMDB never visits it. The only thing you actually need is the API key.":
    "في خانة Application URL اكتب أي عنوان، مثل https://harbor.app أو http://localhost. موقع TMDB لا يفتحه أبدًا. كل ما تحتاج إليه هو مفتاح API.",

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

  // Subtitles, the guide of Live TV, and what the linked services are told
  "Fix subtitle timing automatically": "اضبط توقيت الترجمة تلقائيًا",
  "Harbor compares the subtitle with the sound and moves it when it runs early or late, except in torrents streamed directly.":
    "يقارن هاربور الترجمة بالصوت ويصحّحها إذا سبقته أو تأخرت عنه، إلا في التورنت المباشر.",
  "Subtitles from OpenSubtitles": "ترجمات من OpenSubtitles",
  "Searches the free OpenSubtitles library when a title starts.": "يبحث في مكتبة OpenSubtitles المجانية عند بدء التشغيل.",
  "Subtitles from your add-ons": "ترجمات من إضافاتك",
  "Also asks the add-ons you installed that offer subtitles.": "يطلب الترجمة أيضًا من إضافاتك المثبّتة التي توفّرها.",
  "Let the server convert what this PC can't play": "دع الخادم يحوّل ما لا يعمل على هذا الجهاز",
  "When a file's picture or sound won't open here, a Stremio server turns it into one that does. It uses the server above, or the Stremio app running on this PC.":
    "إذا لم يفتح الملف هنا حوّله خادم Stremio إلى صيغة تعمل: الخادم المكتوب أعلاه، أو برنامج Stremio المفتوح على هذا الجهاز.",
  "Put my languages first in Discover": "قدّم لغاتي في «اكتشف»",
  "Titles in your preferred languages move up in the rows of Discover. Off treats every language the same.":
    "تتقدم الأعمال بلغاتك المفضلة في صفوف «اكتشف». إذا أطفأته تتساوى كل اللغات.",
  "TheTVDB · subscriber PIN": "THETVDB · رمز المشترك",
  "Only if your key asks for it": "فقط إذا كان مفتاحك يطلبه",
  "Needed only with a user-supported key: TheTVDB shows the PIN of your subscription on your account page.":
    "تحتاج إليه مع المفاتيح التي يموّلها المشتركون فقط، وتجده في صفحة حسابك على TheTVDB.",
  "Save where I stopped": "احفظ أين توقفت",
  "Sends your place to Trakt and Simkl when you pause or leave, so another app can go on from there.":
    "يرسل موضعك إلى Trakt وSimkl عند الإيقاف أو الخروج، لتُكمل منه في برنامج آخر.",
  "For the channels of your own playlists.": "لقنوات قوائمك الخاصة.",
  "Channel format": "صيغة القنوات",
  "For Xtream playlists. When channels stop or don't open, try the other one.":
    "لقوائم Xtream. إذا كانت القنوات تتقطع أو لا تفتح، جرّب الصيغة الأخرى.",
  "Move the times of the guide": "حرّك مواعيد الدليل",
  "When programs show at the wrong hour, move the guide until it matches the channel.":
    "إذا ظهرت البرامج في غير وقتها، حرّك الدليل حتى يطابق القناة.",

  // Filters of the source list
  "Filter": "فلتر",
  "Create a custom filter": "إنشاء فلتر خاص",
  "Reset": "إعادة ضبط",
  "{n}+ seeds": "{n}+ مشاركين",
  "up to {n} GB": "إلى {n} جيجا",

  // Days, months and how long ago
  "January": "يناير", "February": "فبراير", "March": "مارس", "April": "أبريل", "May": "مايو", "June": "يونيو",
  "July": "يوليو", "August": "أغسطس", "September": "سبتمبر", "October": "أكتوبر", "November": "نوفمبر", "December": "ديسمبر",
  "Sun": "الأحد", "Mon": "الاثنين", "Tue": "الثلاثاء", "Wed": "الأربعاء", "Thu": "الخميس", "Fri": "الجمعة", "Sat": "السبت",
  "{w}w ago": "قبل {w} أسبوع",
  "{mo}mo ago": "قبل {mo} شهر",
  "{y}y ago": "قبل {y} سنة",

  // Lists of the linked services, and the awards of a person
  "No items found in this section.": "لا يوجد شيء في هذا القسم.",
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
