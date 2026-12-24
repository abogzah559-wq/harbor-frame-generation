const boost: Record<string, string> = {
  "Frame generation & scaling": "توليد الفريمات والتكبير",
  "Frame Generation: On": "توليد الفريمات: مشغّل",
  "Frame Generation: Off": "توليد الفريمات: مطفأ",
  "Toggle frame generation": "تشغيل/إيقاف توليد الفريمات",
  "Frame generation settings": "إعدادات توليد الفريمات",
  "Runs inside Harbor's player. No other program needed.": "يعمل داخل مشغّل هاربور نفسه، بدون أي برنامج آخر.",
  "Reset to defaults": "استعادة الافتراضي",
  "Tip: X2 on a 24 fps episode gives 48 fps. Higher needs a strong GPU.":
    "ملاحظة: X2 على حلقة 24 فريم تعطيك 48 فريم. الأعلى يحتاج كرت شاشة قوي.",
  "Blends frames to your screen's refresh rate. Very light, works on any GPU.":
    "يمزج الفريمات حسب تردّد شاشتك. خفيف جدًا ويعمل على أي كرت شاشة.",
  "Stay on for the next episodes": "يبقى مفعّلًا للحلقات التالية",
  "Head start": "يسبق المشهد",
  "RIFE works this far ahead of the picture, so heavy scenes never stutter. Uses more memory and takes a moment longer after a seek.":
    "يجهّز RIFE الفريمات قبل وصولك إليها بهذه المدة، فلا تتقطّع المشاهد الثقيلة. يستهلك ذاكرة أكثر، ويحتاج بعد التقديم إلى لحظة إضافية.",
  "1 s": "ثانية",
  "2 s": "ثانيتين",
  Downloading: "جارٍ تحميل",
  Shaders: "فلاتر رفع الدقة",
  "There isn't enough free space on the disk for Boost's files.": "لا توجد مساحة كافية على القرص لملفات Boost.",
  "Boost's files could not be downloaded. Check your internet connection, then turn Boost on again.":
    "تعذّر تنزيل ملفات Boost. تأكد من اتصال الإنترنت، ثم شغّل Boost من جديد.",
  "Working…": "جارٍ التجهيز…",
  "About 60 MB downloads once, the first time you turn it on.": "يُنزَّل حوالي 60 ميجا مرة واحدة، عند أول تشغيل.",
  "A small download happens once, the first time you turn it on.": "تنزيل صغير مرة واحدة، عند أول تشغيل.",
  "Applying…": "جارٍ التطبيق…",
  // Boost settings panel
  "Harbor Boost": "هاربور Boost",
  "Frame generation": "توليد الفريمات",
  "AI (RIFE)": "ذكاء اصطناعي (RIFE)",
  Smooth: "سلس",
  "Creates new in-between frames with AI. Smoothest, needs a capable GPU.":
    "يصنع فريمات جديدة بين الفريمات بالذكاء الاصطناعي. الأنعم، ويحتاج كرت شاشة قوي.",
  "Frame generation is off. Upscaling can still be used.": "توليد الفريمات مطفأ. يمكنك استخدام التكبير وحده.",
  Fastest: "الأسرع",
  Fast: "سريع",
  Balanced: "متوازن",
  "Best quality": "أعلى جودة",
  Output: "الناتج",
  Multiplier: "مضاعِف",
  "Target FPS": "فريمات مستهدفة",
  "Processing resolution": "دقة المعالجة",
  "Larger videos are scaled down before frame generation, then upscaled back to your screen.":
    "الفيديو الأكبر يُصغَّر قبل توليد الفريمات، ثم يُكبَّر إلى حجم شاشتك.",
  "Now: {h}p": "حاليًا: {h}p",
  "Scene detection": "كشف تغيّر المشهد",
  "Skips blending across hard cuts, so scene changes stay clean.":
    "لا يدمج بين اللقطات المختلفة، فيبقى الانتقال بين المشاهد نظيفًا.",
  "Faster motion estimation": "تقدير حركة أسرع",
  "Estimates motion at half resolution. Lighter, slightly less precise.":
    "يحسب الحركة على نصف الدقة. أخف على الكرت، وأقل دقة بقليل.",
  Upscaling: "التكبير",
  "Sharpens the picture when it is scaled up to your screen.": "يحسّن حدّة الصورة عندما تُكبَّر إلى حجم شاشتك.",
  Sharpness: "الحدّة",
  General: "عام",
  Hide: "إخفاء",
  Show: "إظهار",
  "Graphics card": "كرت الشاشة",
  "Auto picks the dedicated GPU. Change it only if frame generation runs on the wrong one.":
    "يختار التلقائي كرت الشاشة الأساسي. غيّره فقط إذا عمل توليد الفريمات على الكرت الخطأ.",
  "GPU threads": "مسارات المعالجة",
  Components: "المكوّنات",
  "Upscaling shaders": "ملفات التكبير",
  "VapourSynth runtime": "بيئة VapourSynth",
  "RIFE engine": "محرّك RIFE",
  "Model {m}": "النموذج {m}",
  Ready: "جاهز",
  "Not downloaded": "غير محمّل",
  "Up to 1080p, lower only if your GPU needs it. 4K and 1440p videos are processed at 1080p and upscaled back.":
    "حتى 1080p، ويخفض الدقة فقط إذا احتاج كرتك. تُعالَج أفلام 4K و1440p على 1080p ثم تُكبَّر من جديد.",
  "Picks the smoothest frame rate that fits your GPU limit and divides your screen's refresh rate evenly.":
    "يختار أنعم عدد فريمات يناسب حد كرتك وينقسم على تردّد شاشتك بالتساوي.",
  "Your own frame rate, capped at the screen's refresh rate.": "عدد فريمات تختاره أنت، ولا يتعدى تردّد الشاشة.",
  "GPU limit": "حد استهلاك الكرت",
  "Boost keeps total GPU use under this, lowering frame rate or resolution when needed.":
    "يُبقي Boost استهلاك الكرت كله تحت هذا الحد، ويخفض الفريمات أو الدقة عند الحاجة.",
  "Measuring your GPU…": "جارٍ قياس قوة كرتك…",
  "Screen {hz} Hz. Your GPU makes {f} new frames a second at 1080p with this model.":
    "شاشتك {hz} هرتز، وكرتك يصنع {f} فريم جديد في الثانية على 1080p بهذا النموذج.",
  "Once only, about 10 seconds.": "مرة واحدة فقط، حوالي 10 ثوانٍ.",
  "Once only, about 10 seconds. The video goes on by itself.": "مرة واحدة فقط، حوالي 10 ثوانٍ، ثم يكمل الفيديو تلقائيًا.",
  "Best quality this video can get, within your limit.": "أعلى جودة لهذا الفيديو، والكرت مرتاح تحت الحد.",
  "This video already fills your screen's refresh rate": "الفيديو يطابق تردّد شاشتك أصلًا",
  "There are no frames to add, so your GPU stays free.": "لا توجد فريمات لإضافتها، فيبقى الكرت مرتاحًا.",
  "GPU use": "استهلاك الكرت",
  "Measured now: {n}%": "الاستهلاك الفعلي الآن: {n}%",
  "Auto uses the fewest that reach your card's full speed.": "يختار التلقائي أقل عدد يوصل كرتك إلى سرعته الكاملة.",
  "Sync mode": "وضع المزامنة",
  "Auto locks frames to the screen, and follows the sound instead on G-Sync and FreeSync screens.":
    "يربط التلقائي الفريمات بالشاشة، ويتبع الصوت مع شاشات G-Sync وFreeSync.",
  Screen: "الشاشة",
  Sound: "الصوت",
  "Boost log": "سجل Boost",
  "A text file about how Boost runs on this PC. It stays here and is never sent; share it yourself if you need help.":
    "ملف نصي يشرح كيف عمل Boost على جهازك. يبقى لديك ولا يُرسل إلى أي مكان، وترسله أنت إذا احتجت إلى مساعدة.",
  "Open the log file": "افتح ملف السجل",
  "Smooth mode is on instead.": "شغّلنا الوضع السلس بدلًا منه.",
  "AI frames could not run for this video. The reason is in the Boost log.":
    "لم يعمل الذكاء الاصطناعي على هذا الفيديو. السبب مكتوب في سجل Boost.",
  "Your graphics card ran out of memory. Close other programs that use it, or choose 720p processing.":
    "ذاكرة كرت الشاشة لم تكفِ. أغلق البرامج الأخرى التي تستخدمه، أو اختر معالجة 720p.",
  "The graphics driver stopped answering. Updating it usually helps.": "توقّف تعريف كرت الشاشة عن الرد. تحديثه يحل المشكلة غالبًا.",
  "The graphics driver doesn't support Vulkan properly. Update it, or choose another card in the advanced settings.":
    "تعريف كرت الشاشة لا يدعم Vulkan جيدًا. حدّثه، أو اختر كرتًا آخر من الإعدادات المتقدمة.",
  "Some Boost files are missing or blocked by an antivirus. Turn Boost off and on to download them again.":
    "بعض ملفات Boost ناقصة أو يمنعها برنامج الحماية. أطفئ Boost وشغّله لتُنزَّل من جديد.",
  "The VapourSynth runtime did not start. Restarting Harbor usually fixes it.": "لم تعمل بيئة VapourSynth. إعادة تشغيل هاربور تحل المشكلة غالبًا.",
  "This video skipped frames Boost still needed.": "هذا الفيديو فوّت فريمات كان Boost يحتاجها.",
  "This video's picture format isn't supported by frame generation.": "لا يدعم توليد الفريمات صيغة صورة هذا الفيديو.",
  "Something unexpected happened. The details are in the Boost log.": "حدث شيء غير متوقع. التفاصيل في سجل Boost.",
  "This graphics card is too slow for AI frames with this model.": "كرت الشاشة أبطأ من إنه يولّد فريمات بهذا النموذج.",
  "Measure GPU again": "إعادة قياس الكرت",
  "Use after changing the graphics card or driver. Takes a few seconds.":
    "استخدمه إذا غيّرت كرت الشاشة أو التعريف. ينتهي خلال ثوانٍ.",
  "Measure now": "قِس الآن",
  "Your GPU can't reach this output with these settings. Try RIFE 4.6 or Auto output.":
    "لا يصل كرتك إلى هذا الناتج بهذه الإعدادات. جرّب RIFE 4.6 أو اجعل الناتج تلقائيًا.",
  "Boost lowered its load to keep playback smooth.": "خفّف Boost الحمل ليبقى التشغيل سلسًا.",
  "Frame generation failed to start": "لم يعمل توليد الفريمات",
};

export default boost;
