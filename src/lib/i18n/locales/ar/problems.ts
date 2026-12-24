/** What went wrong, in Arabic. See ../../errors.ts for how a raw error gets here. */
const problems: Record<string, string> = {
  "Something went wrong.": "حدث خطأ ما.",
  "unknown error": "خطأ غير معروف",
  "Request failed": "فشل الطلب",
  "Network error": "مشكلة في الاتصال",

  // known causes
  "That address did not answer with a channel list. Check the link.": "لم يُرجع هذا العنوان قائمة قنوات. تأكد من الرابط.",
  "The channel list stopped loading half way. Try again.": "انقطع تحميل قائمة القنوات في منتصفه. حاول مرة أخرى.",
  "The profile is too large ({n} MB). Remove icons you don't use or delete an old profile, then try again.": "الملف كبير ({n} MB). احذف أيقونات لا تستخدمها أو ملفًا قديمًا، ثم حاول مرة أخرى.",
  "This profile comes from another version of Harbor. Update Harbor or pick an older profile.": "هذا الملف من إصدار آخر من Harbor. حدّث Harbor أو اختر ملفًا أقدم.",
  "The playlist is too large ({n} MB). The limit is 80 MB.": "قائمة القنوات كبيرة ({n} MB)، والحد 80 MB.",
  "The guide file is larger than 200 MB.": "ملف دليل البرامج أكبر من 200 MB.",
  "Trakt answered with an error ({n}). Try again shortly.": "رد Trakt بخطأ ({n}). حاول بعد قليل.",
  "GitHub answered with an error ({n}). Try again shortly.": "رد GitHub بخطأ ({n}). حاول بعد قليل.",
  "Too many requests. Wait a minute and try again.": "الطلبات كثيرة. انتظر دقيقة وحاول مرة أخرى.",
  "The service refused the request ({n}). Check your account or key.": "رفضت الخدمة الطلب ({n}). تأكد من حسابك أو مفتاحك.",
  "The service has nothing at that address ({n}).": "لا يوجد شيء على هذا العنوان ({n}).",
  "The service is having trouble right now ({n}). Try again shortly.": "الخدمة لديها مشكلة الآن ({n}). حاول بعد قليل.",
  "The service answered with an error ({n}).": "ردت الخدمة بخطأ ({n}).",
  "The disk is full.": "القرص ممتلئ.",
  "Windows blocked access to that file or folder.": "منع ويندوز الوصول إلى هذا الملف أو المجلد.",
  "Another program is using that file.": "هناك برنامج آخر يستخدم هذا الملف.",
  "The video converter (ffmpeg) could not finish.": "لم يكمل محوّل الفيديو (ffmpeg) العمل.",
  "The player (mpv) is missing on this device.": "المشغّل (mpv) غير موجود على هذا الجهاز.",
  "It took too long to answer. Try again.": "تأخر الرد. حاول مرة أخرى.",
  "The request was stopped.": "توقف الطلب.",
  "The connection to the service is not secure, so it was stopped.": "الاتصال بالخدمة غير آمن، فأوقفناه.",
  "Couldn't reach the service. Check your connection.": "تعذّر الوصول إلى الخدمة. تأكد من اتصالك.",
  "The file it needs was not found.": "لم نجد الملف المطلوب.",
  "The answer could not be read.": "تعذّرت قراءة الرد.",
  "Couldn't write the file on this device.": "تعذّر حفظ الملف على هذا الجهاز.",

  // the error page
  "An unexpected runtime error occurred.": "حدث خطأ غير متوقع.",
  "Something blew up while rendering. Reload to recover, or send us the technical detail.":
    "حدث خطأ أثناء عرض الصفحة. أعد التحميل، أو أرسل لنا التفاصيل التقنية.",
  "We couldn't find what you were looking for. The wire got snipped: either the page moved, the addon's offline, or something glitched on our end.":
    "لم نجد ما تبحث عنه. إما أن الصفحة انتقلت، أو الإضافة متوقفة، أو حدث خلل من عندنا.",
  "Report sent": "أُرسل البلاغ",
  "Thanks. Tracked as {id}.": "شكرًا لك. رقم البلاغ {id}.",

  // addons
  "Couldn't reach stremio-addons.net": "تعذّر الوصول إلى stremio-addons.net",
  "addon not found": "لم نجد الإضافة",
  "Paste a stremio:// link or an https://…/manifest.json URL.": "الصق رابط stremio://\u200e أو رابط https://…/manifest.json.",
  "Clipboard access was blocked. Paste the link manually.": "لم يُسمح لنا بقراءة الحافظة. الصق الرابط بنفسك.",
  "Paste a manifest URL or stremio:// link.": "الصق رابط الإضافة أو رابط stremio://\u200e.",
  "URL must start with https:// or stremio://": "يجب أن يبدأ الرابط بـ https://\u200e أو stremio://\u200e",
  "That doesn't look like a valid URL.": "هذا الرابط لا يبدو صحيحًا.",
  "Manifest is not a JSON object.": "ملف تعريف الإضافة غير صالح.",
  "Manifest is missing an `id`.": "ملف تعريف الإضافة ناقص: لا يوجد فيه معرّف.",
  "Manifest is missing a `name`.": "ملف تعريف الإضافة ناقص: لا يوجد فيه اسم.",
  "Response wasn't valid JSON. The URL may not be a Stremio manifest.": "الرد غير مفهوم. ربما الرابط ليس لإضافة Stremio.",

  // signing in
  "No sign-in key received. Try again.": "لم يصلنا مفتاح الدخول. حاول مرة أخرى.",
  "Signing in through Stremio needs the desktop app.": "الدخول عن طريق Stremio يحتاج برنامج سطح المكتب.",
  "Timed out waiting for the browser. Try again.": "تأخر رد المتصفح. حاول مرة أخرى.",
  "Sign-in failed.": "فشل تسجيل الدخول.",
  "Failed to start authorization": "تعذّر بدء الربط",
  "User not authenticated": "لم تسجّل الدخول",
  "Paste the code from AniList to continue": "الصق الرمز من AniList للمتابعة",
  "AniList rejected that code. Authorize again and paste the newest one.": "رفض AniList الرمز. اربط من جديد والصق آخر رمز.",
  "AniList did not return a token. Try authorizing again.": "لم يكمل AniList الربط. حاول مرة أخرى.",
  "AniList did not confirm the update.": "لم يؤكّد AniList التحديث.",
  "MAL_CLIENT_ID not configured. Set VITE_MAL_CLIENT_ID in your .env or register an app at https://myanimelist.net/apiconfig.":
    "الربط مع MyAnimeList غير متاح في هذه النسخة.",
  "MyAnimeList is not configured in this build.": "الربط مع MyAnimeList غير متاح في هذه النسخة.",
  "Paste the code from MyAnimeList to continue": "الصق الرمز من MyAnimeList للمتابعة",
  "Session expired. Start over and authorize again.": "انتهت الجلسة. ابدأ الربط من جديد.",
  "MAL did not return a token. Try authorizing again.": "لم يكمل MyAnimeList الربط. حاول مرة أخرى.",
  "MAL did not confirm the update.": "لم يؤكّد MyAnimeList التحديث.",
  "Couldn't reach MyAnimeList.": "تعذّر الوصول إلى MyAnimeList.",
  "No TMDB ID available for rating": "لا يمكننا تقييم هذا العمل لأنه بلا رقم في TMDB",

  // files, fonts, themes, profiles
  "That file is not valid JSON.": "هذا الملف غير صالح.",
  "Unrecognized file.": "ملف غير معروف.",
  "This is not a Harbor backup file.": "هذا ليس ملف نسخة احتياطية من Harbor.",
  "This backup has no data in it.": "النسخة الاحتياطية فارغة.",
  "This backup contained nothing restorable.": "لا يوجد ما يُستعاد من هذه النسخة.",
  "Use a TTF, OTF, WOFF or WOFF2 file.": "استخدم ملف TTF أو OTF أو WOFF أو WOFF2.",
  "That font is over 8 MB. Try a lighter file.": "الخط أكبر من 8 MB. جرّب ملف أخف.",
  "That file is not a valid font.": "هذا الملف ليس خطًا صالحًا.",
  "This file isn't a readable theme.": "تعذّرت قراءة ملف الثيم.",
  "This file isn't a Harbor theme.": "هذا الملف ليس ثيمًا لـ Harbor.",
  "Theme is missing a name.": "الثيم بلا اسم.",
  "This theme's preview colors look invalid.": "ألوان معاينة هذا المظهر غير صحيحة.",
  "This theme is missing its colors.": "هذا الثيم تنقصه الألوان.",
  "This theme file is missing a name.": "ملف الثيم ليس فيه اسم.",
  "This theme file is missing its colors.": "ملف الثيم تنقصه الألوان.",
  "This looks like a Base16 scheme but its colors couldn't be read.": "يبدو ملف ألوان Base16، لكن تعذّرت قراءة ألوانه.",
  "This looks like a Spicetify color.ini but no readable schemes were found.": "يبدو ملف color.ini من Spicetify، لكن لم نجد فيه ألوانًا مقروءة.",
  "This looks like a Kodi colors file but no <color> entries parsed.": "يبدو ملف ألوان من Kodi، لكن لم نجد فيه ألوانًا.",
  "Unrecognized theme format. Harbor imports its own themes plus Base16, Spicetify, and Kodi color files.":
    "صيغة الثيم غير معروفة. يستورد Harbor ثيماته، وملفات الألوان من Base16 وSpicetify وKodi.",
  "Could not reach the theme library.": "تعذّر الوصول إلى مكتبة الثيمات.",
  "Download failed.": "فشل التنزيل.",
  "Could not save your rating.": "تعذّر حفظ تقييمك.",
  "Upload failed.": "فشل الرفع.",
  "Could not delete.": "تعذّر الحذف.",
  "Could not serialize profile (a value may be circular).": "تعذّر حفظ الترتيب لأن فيه قيمة غير صالحة.",
  "Your browser's storage is full. Remove custom icons or delete profiles to free up space, then try again.":
    "امتلأت مساحة الحفظ. احذف أيقونات خاصة أو ترتيبات قديمة، ثم حاول مرة أخرى.",
  "Save failed for an unknown reason.": "فشل الحفظ، والسبب غير معروف.",
  "Not valid JSON. The file may be corrupted.": "الملف غير صالح، وربما يكون تالفًا.",
  "File is not a Harbor layout profile.": "هذا الملف ليس ترتيب مشغّل من Harbor.",
  "Profile file has no chrome config.": "ملف الترتيب ناقص.",
  "Even after auto-shrinking this image is still too big to store. Try one with a tighter crop.":
    "صغّرنا الصورة وما زالت أكبر من أن تُحفظ. جرّب صورة مقصوصة أكثر.",

  // calendar and alerts
  "Couldn't load your library": "تعذّر تحميل مكتبتك",
  "No URL configured": "لا يوجد رابط محدد",
  "Unknown webhook kind": "نوع التنبيه غير معروف",
  "Sending failed. Check the link and try again.": "فشل الإرسال. تأكد من الرابط وحاول مرة أخرى.",

  // Letterboxd
  "Unexpected manifest from Stremboxd.": "وصلنا رد غير متوقع من Stremboxd.",
  "No catalogs returned for this configuration.": "لم تصل أي كتالوجات بهذه الإعدادات.",
  "Letterboxd did not return a watchlist for this username. Check the username is correct and public.":
    "لم يُرجع Letterboxd قائمة مشاهدة لهذا الاسم. تأكد من أن الاسم صحيح والحساب عام.",
  "Invalid configuration.": "الإعدادات غير صحيحة.",
  "Could not reach Stremboxd. Check your connection.": "تعذّر الوصول إلى Stremboxd. تأكد من اتصالك.",
  "Unexpected response from Stremboxd.": "وصلنا رد غير متوقع من Stremboxd.",
  "Could not reach Stremboxd.": "تعذّر الوصول إلى Stremboxd.",

  // live TV
  "HTTP 401: bad username or password. Check the URL credentials with your provider.":
    "اسم المستخدم أو كلمة المرور خطأ (401). راجع البيانات مع مزوّدك.",
  "HTTP 403: your IP or device is blocked from this playlist. Some providers geo-restrict or device-limit accounts.":
    "يحجب المزوّد جهازك أو شبكتك عن هذه القائمة (403). بعض المزوّدين يحددون الدولة أو عدد الأجهزة.",
  "HTTP 404: playlist URL not found on this server. Check the URL for typos.":
    "القائمة غير موجودة على هذا العنوان (404). تأكد من الرابط.",
  "HTTP 429: provider is rate-limiting your account. Wait a minute and try again.":
    "خفّف المزوّد الطلبات على حسابك (429). انتظر دقيقة وحاول مرة أخرى.",
  "HTTP 503: provider is refusing service right now. Most common cause: account is at its max-connections limit (other devices/players still logged in). Close other sessions, or contact your provider if the credentials are valid.":
    "يرفض المزوّد الخدمة الآن (503). غالبًا وصل حسابك إلى حد الأجهزة. أغلق الأجهزة الأخرى، أو تواصل مع مزوّدك إذا كانت بياناتك صحيحة.",
  "Could not resolve playlist hostname. Check the URL for typos.": "لم نجد خادم القائمة. تأكد من الرابط.",
  "Playlist server refused the connection.": "رفض خادم القائمة الاتصال.",
  "Playlist server reset the connection. Some providers reject generic clients; try with their official app to confirm credentials work.":
    "قطع خادم القائمة الاتصال. بعض المزوّدين يرفضون البرامج العامة، فجرّب تطبيقهم وتأكد من أن بياناتك تعمل.",
  "Playlist server returned an empty body": "رد خادم القائمة برد فارغ",
  "No EPG URL available for this playlist": "لا يوجد رابط دليل برامج لهذه القائمة",
  "EPG endpoint returned no programs": "لم يُرجع رابط الدليل أي برامج",
  "EPG source has no URL.": "مصدر الدليل بلا رابط.",
  "Playlist source has no URL.": "مصدر القائمة بلا رابط.",
  "Xtream credentials are incomplete. Check the server URL, username, and password.":
    "بيانات Xtream ناقصة. تأكد من رابط الخادم واسم المستخدم وكلمة المرور.",
  "That does not look like a playlist URL. Use an http(s) M3U link or Xtream server.":
    "هذا لا يبدو رابط قائمة قنوات. استخدم رابط M3U أو خادم Xtream.",
  "Logged in to the Xtream server, but it returned no live channels. The account may have no active package.":
    "دخلنا خادم Xtream ولم يُرجع أي قنوات. ربما لا توجد في الحساب باقة فعّالة.",
  "Playlist parsed but contained no channels.": "قرأنا القائمة وليس فيها أي قناة.",
  "Provider returned a webpage instead of data. The account may be expired, or this is not an Xtream server.":
    "رد المزوّد بصفحة ويب بدل البيانات. ربما الحساب منتهٍ، أو هذا ليس خادم Xtream.",
  "Provider returned a non-JSON response. The account may be expired, or this is not an Xtream server.":
    "رد المزوّد غير مفهوم. ربما الحساب منتهٍ، أو هذا ليس خادم Xtream.",
  "Xtream login did not return account info. Check the server URL.": "لم يُرجع خادم Xtream بيانات الحساب. تأكد من الرابط.",
  "Xtream rejected these credentials (auth failed). Check the server URL, username, and password.":
    "رفض خادم Xtream البيانات. تأكد من رابط الخادم واسم المستخدم وكلمة المرور.",
  "This Xtream account is expired.": "حساب Xtream هذا منتهي.",
  "This Xtream account is banned by the provider.": "حظر المزوّد حساب Xtream هذا.",
  "This Xtream account is disabled by the provider.": "المزوّد موقف حساب Xtream هذا.",

  // playing
  "The bundled streaming engine is not running. Direct torrent play needs the desktop app.":
    "محرك التشغيل متوقف. تشغيل التورنت مباشرة يحتاج برنامج سطح المكتب.",
  "Could not start the local stream proxy. Pick another stream.": "تعذّر تجهيز هذا المصدر. اختر مصدرًا آخر.",
  "This source isn't ready on your debrid yet. Try it again in a moment or pick another.":
    "لم يجهز المصدر بعد في خدمة الديبريد. جرّبه بعد قليل أو اختر غيره.",
  "Your debrid service doesn't support queueing torrents from Harbor yet.": "خدمة الديبريد لديك لا تدعم إضافة التورنت من Harbor.",
  "Couldn't load streams. Check your addons and connection.": "تعذّر تحميل المصادر. تأكد من إضافاتك واتصالك.",
  "No PiP session. Closing.": "لا يوجد فيديو للنافذة العائمة. ستُغلق الآن.",
  "the player closed": "أُغلق المشغّل",
  "Download canceled": "أُلغي التنزيل",
  "Save dialog failed": "تعذّر فتح نافذة الحفظ",
  "Clip save failed": "فشل حفظ المقطع",
  "Frame grab failed": "فشل حفظ اللقطة",
  "GIF export failed": "فشل حفظ صورة GIF",
  "video not ready": "لم يجهز الفيديو بعد",
  "encode failed": "فشل التحويل",
  "no usable model": "لا يوجد نموذج متاح الآن",
  "timed out, hit Restart engine": "تأخر الرد، اضغط «إعادة تشغيل المحرك»",
  "Something went wrong reaching the update server.": "تعذّر الوصول إلى خادم التحديثات.",
  "the protected connection (VPN / proxy) is not available": "الاتصال المحمي (VPN أو بروكسي) غير متاح",
  "No player log yet. Play something first, then export.": "لا يوجد سجل للمشغّل. شغّل شيئًا أولًا، ثم صدّر.",
  "already recording": "التسجيل يعمل بالفعل",
  "not recording": "لا يوجد تسجيل يعمل",
  "not enough playback to clip yet": "شاهد أكثر قليلًا لنتمكن من قص مقطع",
  "Song identification is only supported on Windows for now": "التعرف على الأغاني متاح على ويندوز فقط",
  "Multiview is currently Windows-only": "تعدد الشاشات متاح على ويندوز فقط",
  "Frame generation is not installed yet": "لم يُثبَّت توليد الفريمات بعد",
  "Upscaling shaders are not installed yet": "لم تُثبَّت ملفات رفع الدقة بعد",
  "Couldn't reach the device. Check it's on the same Wi-Fi as your computer.":
    "تعذّر الوصول إلى الجهاز. تأكد من أنه على شبكة الواي فاي نفسها.",
  "Device dropped the connection. It may be busy with another app, asleep, or another phone is already casting to it. Wake the screen, stop other casts, and try again.":
    "قطع الجهاز الاتصال. ربما هو مشغول أو نائم أو يعرض عليه جوال آخر. شغّل الشاشة، وأوقف العرض الآخر، وحاول مرة أخرى.",
  "Device refused the connection. Try restarting it.": "الجهاز رفض الاتصال. جرّب تعيد تشغيله.",
  "Secure handshake failed. Make sure the TV is on the same network, and update its firmware if this keeps happening.":
    "فشل الاتصال الآمن. تأكد من أن التلفزيون على الشبكة نفسها، وحدّث نظامه إذا تكرر ذلك.",
  "AirPlay 404 — this device doesn't actually support AirPlay's legacy /play endpoint (common for Sonos and some non-Apple speakers that advertise AirPlay but only work with the AirPlay 2 pairing protocol). Try the DLNA / UPnP entry for this device, or use a Chromecast / Roku.":
    "هذا الجهاز لا يدعم تشغيل الفيديو عبر AirPlay. جرّب اسمه الآخر (DLNA)، أو استخدم Chromecast أو Roku.",
  "No active Chromecast session": "لا يوجد عرض يعمل على Chromecast",
  "Receiver did not return session info": "لم يرد الجهاز ببيانات العرض",

  "Harbor's peer-to-peer engine is warming up. This clears on its own in a few seconds, then Play works.":
    "محرك التورنت يجهّز نفسه. ينتهي خلال ثوانٍ، ثم يعمل زر التشغيل.",
  "This stream isn't cached on your debrid yet. Try a different one from the list.": "لم يجهز هذا المصدر في الديبريد بعد. اختر غيره من القائمة.",
  "Your debrid is still adding this torrent. Give it 30-60s and hit Play again, or pick a cached source from the list.":
    "ما زال الديبريد يضيف هذا التورنت. انتظر من 30 إلى 60 ثانية وشغّل مرة أخرى، أو اختر مصدرًا جاهزًا.",
  "Your debrid took too long to respond. Hit Play again, or try another stream.": "تأخر الديبريد في الرد. شغّل مرة أخرى أو جرّب مصدرًا آخر.",
  "Your debrid couldn't fetch this torrent (no seeders). Pick a different source.": "لم يتمكن الديبريد من جلب هذا التورنت لأنه بلا مشاركين. اختر مصدرًا آخر.",
  "Your debrid hit an error on this torrent. Pick a different source.": "حدث خطأ في الديبريد مع هذا التورنت. اختر مصدرًا آخر.",
  "Your debrid served a placeholder/error video instead of the real file. Pick another stream.": "أعطانا الديبريد فيديو خطأ بدل الملف الأصلي. اختر مصدرًا آخر.",
  "None of your debrid services could deliver a working file. Pick another stream.": "لم تقدّم أي خدمة ديبريد لديك ملفًا يعمل. اختر مصدرًا آخر.",
  "None of your debrid services could resolve this stream. Try a different one.": "لم تتمكن أي خدمة ديبريد لديك من تجهيز هذا المصدر. جرّب غيره.",
  "Add a debrid provider in Settings first.": "أضف خدمة ديبريد من الإعدادات أول.",
  "Remote streaming server unreachable. Strict mode is on, so local fallback is disabled.":
    "تعذّر الوصول إلى خادم التشغيل البعيد. الوضع الصارم مفعّل، فلا نعود إلى المحرك المحلي.",
  "Remote streaming server unreachable. Check the address in Settings > P2P & servers and that the server machine is online.":
    "تعذّر الوصول إلى خادم التشغيل البعيد. راجع عنوانه في إعدادات التورنت والخوادم، وتأكد من أن جهازه يعمل.",
  "Couldn't reach any peers for this torrent. If this keeps happening, your network or ISP is likely blocking torrents (the local port doesn't matter) - use a debrid service or a VPN.":
    "لم نجد أي مشارك لهذا التورنت. إذا تكرر ذلك، فغالبًا شبكتك أو مزوّد الإنترنت يحجب التورنت. استخدم خدمة ديبريد أو VPN.",
  "Direct torrent streaming is turned off. Turn it on in Settings > P2P & servers to stream torrents without a debrid.":
    "تشغيل التورنت المباشر مطفأ. شغّله من إعدادات التورنت والخوادم ليعمل بدون ديبريد.",
  "This stream has no playable source.": "لا يوجد في هذا المصدر ما يعمل.",
  "This addon isn't fully configured. Open its setup page and finish the wizard.": "لم يكتمل إعداد هذه الإضافة. افتح صفحة الإعداد وأكمل الخطوات.",
  "This source only opens in an external browser, not in Harbor's player.": "هذا المصدر يفتح في المتصفح فقط، وليس في مشغّل Harbor.",
  "This is a YouTube link, not a video file. Open it in a browser instead.": "هذا رابط YouTube وليس ملف فيديو. افتحه في المتصفح.",
  "This is a raw NZB file. It needs SABnzbd or NZBGet to download first, then play.": "هذا ملف NZB خام. يحتاج إلى SABnzbd أو NZBGet لينزّله أولًا، ثم يعمل.",
  "Your debrid key was rejected. Check it in Settings.": "الديبريد رفض مفتاحك. راجعه في الإعدادات.",
  "Your debrid subscription has expired.": "اشتراكك في الديبريد انتهى.",
  "The debrid service is rate-limiting us. Try again in a moment.": "الطلبات على الديبريد كثيرة. حاول بعد قليل.",
  "Cancelled.": "أُلغي.",
  "RuntimeError": "حدث خطأ في البرنامج",
  "Unhandled promise rejection.": "خطأ داخلي بلا تفاصيل.",
  "Codec not supported in WebView2. Falling back is required, or pick a different stream.": "ترميز هذا الفيديو غير مدعوم هنا. اختر مصدرًا آخر.",
  "This format isn't playable here. Try a different stream or wait for the mpv backend.": "هذه الصيغة لا تعمل هنا. جرّب مصدرًا آخر.",
  "Network error while loading the video.": "انقطع الاتصال أثناء تحميل الفيديو.",
  "Playback failed.": "لم يعمل الفيديو.",
  "mpv plays in its own window. Controls remain here.": "الفيديو في نافذة mpv وحده، وأزرار التحكم هنا.",

  // watching together
  "The watch together relay is over its daily limit right now. Try again later, or point it at another relay in Settings.":
    "وصل مُرحّل المشاهدة الجماعية إلى حده اليومي. حاول لاحقًا، أو ضع مُرحّلًا آخر من الإعدادات.",
  "The relay is reachable but refused the room, most likely over its daily limit. Try again later, or switch relays in Settings.":
    "المُرحّل يعمل لكنه رفض الغرفة، وغالبًا وصل إلى حده اليومي. حاول لاحقًا، أو غيّر المُرحّل من الإعدادات.",
  "The watch together relay is unreachable. Check the relay URL in Settings or your connection.":
    "تعذّر الوصول إلى مُرحّل المشاهدة الجماعية. تأكد من رابطه في الإعدادات ومن اتصالك.",
  "Relay deploy is only available in the Harbor desktop app. Open Harbor outside the browser to continue.":
    "نشر المُرحّل متاح في برنامج سطح المكتب فقط. افتح Harbor خارج المتصفح للمتابعة.",
  "Could not reach the relay.": "تعذّر الوصول إلى المُرحّل.",
  "This Cloudflare account doesn't have a workers.dev subdomain yet.": "حساب Cloudflare هذا ليس لديه نطاق workers.dev.",
  "Cloudflare request failed": "فشل الطلب من Cloudflare",
};

export default problems;
