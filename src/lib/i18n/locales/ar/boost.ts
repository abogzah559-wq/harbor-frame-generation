const boost: Record<string, string> = {
  "Frame generation & scaling": "توليد الفريمات والتكبير",
  "Frame Generation & Scaling": "توليد الفريمات والتكبير",
  "Frame Generation: On": "توليد الفريمات: مشغّل",
  "Frame Generation: Off": "توليد الفريمات: مطفأ",
  "Toggle frame generation": "تشغيل/إيقاف توليد الفريمات",
  "Frame generation settings": "إعدادات توليد الفريمات",
  "Runs inside Harbor's player. No other program needed.": "يشتغل داخل مشغّل Harbor نفسه، بدون أي برنامج ثاني.",
  "Reset to defaults": "استعادة الافتراضي",
  "Adaptive: target 0 follows your screen's refresh rate (capped at it).":
    "التكيّفي: لو الهدف 0 يتبع تردّد شاشتك (وما يتجاوزه).",
  "Tip: X2 on a 24 fps episode gives 48 fps. Higher needs a strong GPU.":
    "ملاحظة: X2 على حلقة 24 فريم تعطيك 48 فريم. الأعلى يحتاج كرت شاشة قوي.",
  "Blends frames to your screen's refresh rate. Very light, works on any GPU.":
    "يمزج الفريمات على تردّد شاشتك. خفيف جدًا ويشتغل على أي كرت.",
  "Stay on for the next episodes": "يبقى شغّال للحلقات الجاية",
  "Head start": "يسبق المشهد",
  "RIFE works this far ahead of the picture, so heavy scenes never stutter. Uses more memory and takes a moment longer after a seek.":
    "RIFE يجهّز الفريمات قبل ما توصل لها بهالمدة، فالمشاهد الثقيلة ما تقطّع. يستهلك ذاكرة أكثر، وبعد التقديم ياخذ لحظة زيادة.",
  "1 s": "ثانية",
  "2 s": "ثانيتين",
  Downloading: "جارٍ تحميل",
  Shaders: "فلاتر رفع الدقة",
  "There isn't enough free space on the disk for Boost's files.": "ما فيه مساحة كافية على القرص لملفات Boost.",
  "Boost's files could not be downloaded. Check your internet connection, then turn Boost on again.":
    "ما قدرنا نحمّل ملفات Boost. تأكد من اتصال الإنترنت، وبعدها شغّل Boost من جديد.",
  "Working…": "جارٍ التجهيز…",
  "About 60 MB downloads once, the first time you turn it on.": "يتحمّل تقريبًا 60 ميجا مرة وحدة، أول ما تشغّله.",
  "A small download happens once, the first time you turn it on.": "تحميل صغير مرة وحدة، أول ما تشغّله.",
  "Applying…": "جارٍ التطبيق…",
  // Boost settings panel
  "Harbor Boost": "Harbor Boost",
  "Frame generation": "توليد الفريمات",
  "AI (RIFE)": "ذكاء اصطناعي (RIFE)",
  Smooth: "سلس",
  "Creates new in-between frames with AI. Smoothest, needs a capable GPU.":
    "يصنع فريمات جديدة بين الفريمات بالذكاء الاصطناعي. الأنعم، ويحتاج كرت شاشة قوي.",
  "Frame generation is off. Upscaling can still be used.": "توليد الفريمات مطفأ. تقدر تستخدم التكبير لحاله.",
  Fastest: "الأسرع",
  Fast: "سريع",
  Balanced: "متوازن",
  "Best quality": "أعلى جودة",
  Output: "الناتج",
  Multiplier: "مضاعِف",
  "Target FPS": "فريمات مستهدفة",
  "Processing resolution": "دقة المعالجة",
  Source: "الأصلية",
  "Full quality, and steps down to 1440p or 1080p by itself if your GPU can't keep up (useful for 4K).":
    "جودة كاملة، وينزل لحاله إلى 1440p أو 1080p لو كرتك ما لحق (مفيد مع أفلام 4K).",
  "Always works at the video's own size. 4K needs a very strong GPU.":
    "يشتغل دايم على دقة الفيديو نفسها. أفلام 4K تحتاج كرت قوي جدًا.",
  "Larger videos are scaled down before frame generation, then upscaled back to your screen.":
    "الفيديو الأكبر يتصغّر قبل توليد الفريمات، وبعدين يتكبّر ويرجع لحجم شاشتك.",
  "Now: {h}p": "حاليًا: {h}p",
  "Scene detection": "كشف تغيّر المشهد",
  "Skips blending across hard cuts, so scene changes stay clean.":
    "ما يدمج بين اللقطات المختلفة، فيبقى الانتقال بين المشاهد نظيف.",
  "Faster motion estimation": "تقدير حركة أسرع",
  "Estimates motion at half resolution. Lighter, slightly less precise.":
    "يحسب الحركة على نص الدقة. أخف على الكرت، وأقل دقة بشوي.",
  Upscaling: "التكبير",
  "Sharpens the picture when it is scaled up to your screen.": "يحسّن حدّة الصورة لما تتكبّر على حجم شاشتك.",
  Sharpness: "الحدّة",
  General: "عام",
  Hide: "إخفاء",
  Show: "إظهار",
  "Graphics card": "كرت الشاشة",
  "Auto picks the dedicated GPU. Change it only if frame generation runs on the wrong one.":
    "التلقائي يختار كرت الشاشة الأساسي. غيّره بس لو توليد الفريمات اشتغل على الكرت الغلط.",
  "GPU threads": "مسارات المعالجة",
  Components: "المكوّنات",
  "Upscaling shaders": "ملفات التكبير",
  "VapourSynth runtime": "بيئة VapourSynth",
  "RIFE engine": "محرّك RIFE",
  "Model {m}": "النموذج {m}",
  Ready: "جاهز",
  "Not downloaded": "غير محمّل",
  "Up to 1080p, lower only if your GPU needs it. 4K and 1440p videos are processed at 1080p and upscaled back.":
    "حتى 1080p، وينزل أقل بس لو كرتك يحتاج. أفلام 4K و1440p تتعالج على 1080p وبعدين تتكبّر وترجع.",
  "Works at the video's own size. Above 1080p this is very heavy for any GPU.":
    "يشتغل على دقة الفيديو نفسها. فوق 1080p ثقيل جدًا على أي كرت.",
  "Picks the smoothest frame rate that fits your GPU limit and divides your screen's refresh rate evenly.":
    "يختار أنعم عدد فريمات يناسب حد كرتك وينقسم على تردّد شاشتك بالتساوي.",
  "Your own frame rate, capped at the screen's refresh rate.": "عدد فريمات تختاره أنت، وما يتعدى تردّد الشاشة.",
  "GPU limit": "حد استهلاك الكرت",
  "Boost keeps total GPU use under this, lowering frame rate or resolution when needed.":
    "Boost يخلي استهلاك الكرت كله تحت هذا الحد، وينزّل الفريمات أو الدقة لو احتاج.",
  "Measuring your GPU…": "جارٍ قياس قوة كرتك…",
  "Screen {hz} Hz. Your GPU makes {f} new frames a second at 1080p with this model.":
    "شاشتك {hz} هرتز، وكرتك يصنع {f} فريم جديد في الثانية على 1080p بهذا النموذج.",
  "Once only, about 10 seconds.": "مرة وحدة بس، حوالي 10 ثواني.",
  "Once only, about 10 seconds. The video goes on by itself.": "مرة وحدة بس، حوالي 10 ثواني، وبعدها يكمل الفيديو لحاله.",
  "Best quality this video can get, within your limit.": "أعلى جودة لهذا الفيديو، والكرت مرتاح تحت الحد.",
  "This video already fills your screen's refresh rate": "الفيديو أصلًا على قد تردّد شاشتك",
  "There are no frames to add, so your GPU stays free.": "ما فيه فريمات تنضاف، فالكرت يبقى مرتاح.",
  "GPU use": "استهلاك الكرت",
  "Measured now: {n}%": "الاستهلاك الفعلي الحين: {n}%",
  "Auto uses the fewest that reach your card's full speed.": "التلقائي يختار أقل عدد يوصل كرتك لسرعته الكاملة.",
  "Sync mode": "وضع المزامنة",
  "Auto locks frames to the screen, and follows the sound instead on G-Sync and FreeSync screens.":
    "التلقائي يربط الفريمات بالشاشة، ومع شاشات G-Sync وFreeSync يمشي مع الصوت.",
  Screen: "الشاشة",
  Sound: "الصوت",
  "Boost log": "سجل Boost",
  "A text file about how Boost runs on this PC. It stays here and is never sent; share it yourself if you need help.":
    "ملف نصي يشرح كيف اشتغل Boost على جهازك. يبقى عندك وما ينرسل لأي مكان، وترسله أنت لو احتجت مساعدة.",
  "Open the log file": "افتح ملف السجل",
  "Smooth mode is on instead.": "شغّلنا الوضع السلس بداله.",
  "AI frames could not run for this video. The reason is in the Boost log.":
    "الذكاء الاصطناعي ما قدر يشتغل على هذا الفيديو. السبب مكتوب في سجل Boost.",
  "Your graphics card ran out of memory. Close other programs that use it, or choose 720p processing.":
    "ذاكرة كرت الشاشة ما كفت. سكّر البرامج الثانية اللي تستخدمه، أو اختر معالجة 720p.",
  "The graphics driver stopped answering. Updating it usually helps.": "تعريف كرت الشاشة وقف عن الرد. تحديثه غالبًا يحلها.",
  "The graphics driver doesn't support Vulkan properly. Update it, or choose another card in the advanced settings.":
    "تعريف كرت الشاشة ما يدعم Vulkan زين. حدّثه، أو اختر كرت ثاني من الإعدادات المتقدمة.",
  "Some Boost files are missing or blocked by an antivirus. Turn Boost off and on to download them again.":
    "فيه ملفات من Boost ناقصة أو مانعها برنامج الحماية. طفّ Boost وشغّله عشان يحمّلها من جديد.",
  "The VapourSynth runtime did not start. Restarting Harbor usually fixes it.": "بيئة VapourSynth ما اشتغلت. إعادة تشغيل Harbor غالبًا تحلها.",
  "This video skipped frames Boost still needed.": "هذا الفيديو فوّت فريمات كان Boost يحتاجها.",
  "This video's picture format isn't supported by frame generation.": "صيغة صورة هذا الفيديو ما يدعمها توليد الفريمات.",
  "Something unexpected happened. The details are in the Boost log.": "صار شي غير متوقع. التفاصيل في سجل Boost.",
  "This graphics card is too slow for AI frames with this model.": "كرت الشاشة أبطأ من إنه يولّد فريمات بهذا النموذج.",
  "Measure GPU again": "إعادة قياس الكرت",
  "Use after changing the graphics card or driver. Takes a few seconds.":
    "استخدمه لو غيّرت كرت الشاشة أو التعريف. ياخذ ثواني.",
  "Measure now": "قِس الحين",
  "Your GPU can't reach this output with these settings. Try RIFE 4.6 or Auto output.":
    "كرتك ما يقدر يوصل لهذا الناتج بهالإعدادات. جرّب RIFE 4.6 أو خلّ الناتج تلقائي.",
  "Boost lowered its load to keep playback smooth.": "Boost خفّف الحمل عشان يبقى التشغيل سلس.",
  "Frame generation failed to start": "توليد الفريمات ما اشتغل",
  "Your GPU couldn't keep up, so frame generation now works at {h}p.":
    "كرتك ما لحق، فصار توليد الفريمات يشتغل على {h}p.",
  "Your GPU still can't keep up. Try the RIFE 4.6 model with X2.":
    "كرتك لسا ما يلحق. جرّب نموذج RIFE 4.6 مع ×2.",
};

export default boost;
