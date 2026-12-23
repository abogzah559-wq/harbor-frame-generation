/** What went wrong, in Arabic. See ../../errors.ts for how a raw error gets here. */
const problems: Record<string, string> = {
  "Something went wrong.": "صار خطأ ما.",
  "unknown error": "خطأ غير معروف",
  "Request failed": "ما نجح الطلب",
  "Network error": "مشكلة في الاتصال",

  // known causes
  "That address did not answer with a channel list. Check the link.": "هالرابط ما رجّع قائمة قنوات. تأكد من الرابط.",
  "The channel list stopped loading half way. Try again.": "انقطع تحميل قائمة القنوات في النص. جرّب مرة ثانية.",
  "The profile is too large ({n} MB). Remove icons you don't use or delete an old profile, then try again.": "الملف كبير ({n} MB). احذف أيقونات ما تستخدمها أو ملف قديم، ثم جرّب مرة ثانية.",
  "This profile comes from another version of Harbor. Update Harbor or pick an older profile.": "هذا الملف من إصدار ثاني من Harbor. حدّث Harbor أو اختر ملف أقدم.",
  "The playlist is too large ({n} MB). The limit is 80 MB.": "قائمة القنوات كبيرة ({n} MB)، والحد 80 MB.",
  "The guide file is larger than 200 MB.": "ملف دليل البرامج أكبر من 200 MB.",
  "Trakt answered with an error ({n}). Try again shortly.": "Trakt رد بخطأ ({n}). جرّب بعد شوي.",
  "GitHub answered with an error ({n}). Try again shortly.": "GitHub رد بخطأ ({n}). جرّب بعد شوي.",
  "Too many requests. Wait a minute and try again.": "الطلبات كثيرة. انتظر دقيقة وجرّب مرة ثانية.",
  "The service refused the request ({n}). Check your account or key.": "الخدمة رفضت الطلب ({n}). تأكد من حسابك أو مفتاحك.",
  "The service has nothing at that address ({n}).": "ما فيه شي على هذا العنوان ({n}).",
  "The service is having trouble right now ({n}). Try again shortly.": "الخدمة عندها مشكلة الحين ({n}). جرّب بعد شوي.",
  "The service answered with an error ({n}).": "الخدمة ردت بخطأ ({n}).",
  "The disk is full.": "القرص ممتلئ.",
  "Windows blocked access to that file or folder.": "ويندوز منع الوصول لهذا الملف أو المجلد.",
  "Another program is using that file.": "فيه برنامج ثاني يستخدم هذا الملف.",
  "The video converter (ffmpeg) could not finish.": "محوّل الفيديو (ffmpeg) ما قدر يكمّل.",
  "The player (mpv) is missing on this device.": "المشغّل (mpv) مو موجود على هذا الجهاز.",
  "It took too long to answer. Try again.": "تأخر الرد. جرّب مرة ثانية.",
  "The request was stopped.": "توقف الطلب.",
  "The connection to the service is not secure, so it was stopped.": "الاتصال بالخدمة غير آمن، فأوقفناه.",
  "Couldn't reach the service. Check your connection.": "ما قدرنا نوصل للخدمة. تأكد من اتصالك.",
  "The file it needs was not found.": "ما لقينا الملف المطلوب.",
  "The answer could not be read.": "ما قدرنا نقرأ الرد.",
  "Couldn't write the file on this device.": "ما قدرنا نحفظ الملف على هذا الجهاز.",

  // the error page
  "An unexpected runtime error occurred.": "صار خطأ غير متوقع.",
  "Something blew up while rendering. Reload to recover, or send us the technical detail.":
    "صار خطأ وإحنا نعرض الصفحة. أعد التحميل، أو أرسل لنا التفاصيل التقنية.",
  "We couldn't find what you were looking for. The wire got snipped: either the page moved, the addon's offline, or something glitched on our end.":
    "ما لقينا اللي تدوّر عليه. يا إن الصفحة انتقلت، أو الإضافة متوقفة، أو صار خلل من عندنا.",
  "Report sent": "انرسل البلاغ",
  "Thanks. Tracked as {id}.": "شكرًا لك. رقم البلاغ {id}.",

  // addons
  "Couldn't reach stremio-addons.net": "ما قدرنا نوصل لـ stremio-addons.net",
  "addon not found": "ما لقينا الإضافة",
  "Paste a stremio:// link or an https://…/manifest.json URL.": "الصق رابط stremio:// أو رابط https://…/manifest.json.",
  "Clipboard access was blocked. Paste the link manually.": "ما انسمح لنا نقرأ الحافظة. الصق الرابط بنفسك.",
  "Paste a manifest URL or stremio:// link.": "الصق رابط الإضافة أو رابط stremio://.",
  "URL must start with https:// or stremio://": "الرابط لازم يبدأ بـ https:// أو stremio://",
  "That doesn't look like a valid URL.": "هذا الرابط ما يبدو صحيح.",
  "Manifest is not a JSON object.": "ملف تعريف الإضافة غير صالح.",
  "Manifest is missing an `id`.": "ملف تعريف الإضافة ناقص: ما فيه معرّف.",
  "Manifest is missing a `name`.": "ملف تعريف الإضافة ناقص: ما فيه اسم.",
  "Response wasn't valid JSON. The URL may not be a Stremio manifest.": "الرد غير مفهوم. يمكن الرابط مو لإضافة Stremio.",

  // signing in
  "No sign-in key received. Try again.": "ما وصلنا مفتاح الدخول. جرّب مرة ثانية.",
  "Signing in through Stremio needs the desktop app.": "الدخول عن طريق Stremio يحتاج برنامج سطح المكتب.",
  "Timed out waiting for the browser. Try again.": "انتظرنا المتصفح وتأخر. جرّب مرة ثانية.",
  "Sign-in failed.": "ما نجح تسجيل الدخول.",
  "Failed to start authorization": "ما قدرنا نبدأ الربط",
  "User not authenticated": "ما سجّلت الدخول",
  "Paste the code from AniList to continue": "الصق الرمز من AniList عشان تكمّل",
  "AniList rejected that code. Authorize again and paste the newest one.": "AniList رفض الرمز. اربط من جديد والصق آخر رمز.",
  "AniList did not return a token. Try authorizing again.": "AniList ما أكمل الربط. جرّب مرة ثانية.",
  "AniList did not confirm the update.": "AniList ما أكّد التحديث.",
  "MAL_CLIENT_ID not configured. Set VITE_MAL_CLIENT_ID in your .env or register an app at https://myanimelist.net/apiconfig.":
    "الربط مع MyAnimeList غير متاح في هذي النسخة.",
  "MyAnimeList is not configured in this build.": "الربط مع MyAnimeList غير متاح في هذي النسخة.",
  "Paste the code from MyAnimeList to continue": "الصق الرمز من MyAnimeList عشان تكمّل",
  "Session expired. Start over and authorize again.": "انتهت الجلسة. ابدأ الربط من جديد.",
  "MAL did not return a token. Try authorizing again.": "MyAnimeList ما أكمل الربط. جرّب مرة ثانية.",
  "MAL did not confirm the update.": "MyAnimeList ما أكّد التحديث.",
  "Couldn't reach MyAnimeList.": "ما قدرنا نوصل لـ MyAnimeList.",
  "No TMDB ID available for rating": "ما نقدر نقيّم هذا العمل لأن ما له رقم في TMDB",

  // files, fonts, themes, profiles
  "That file is not valid JSON.": "هذا الملف غير صالح.",
  "Unrecognized file.": "ملف غير معروف.",
  "This is not a Harbor backup file.": "هذا مو ملف نسخة احتياطية من Harbor.",
  "This backup has no data in it.": "النسخة الاحتياطية فاضية.",
  "This backup contained nothing restorable.": "ما فيه شي ينسترجع من هذي النسخة.",
  "Use a TTF, OTF, WOFF or WOFF2 file.": "استخدم ملف TTF أو OTF أو WOFF أو WOFF2.",
  "That font is over 8 MB. Try a lighter file.": "الخط أكبر من 8 MB. جرّب ملف أخف.",
  "That file is not a valid font.": "هذا الملف مو خط صالح.",
  "This file isn't a readable theme.": "ما قدرنا نقرأ ملف المظهر.",
  "This file isn't a Harbor theme.": "هذا الملف مو مظهر لـ Harbor.",
  "Theme is missing a name.": "المظهر ما له اسم.",
  "This theme's preview colors look invalid.": "ألوان معاينة هذا المظهر غير صحيحة.",
  "This theme is missing its colors.": "هذا المظهر ناقصته الألوان.",
  "This theme file is missing a name.": "ملف المظهر ما فيه اسم.",
  "This theme file is missing its colors.": "ملف المظهر ناقصته الألوان.",
  "This looks like a Base16 scheme but its colors couldn't be read.": "يبدو ملف ألوان Base16، بس ما قدرنا نقرأ ألوانه.",
  "This looks like a Spicetify color.ini but no readable schemes were found.": "يبدو ملف color.ini من Spicetify، بس ما لقينا فيه ألوان تنقرأ.",
  "This looks like a Kodi colors file but no <color> entries parsed.": "يبدو ملف ألوان من Kodi، بس ما لقينا فيه ألوان.",
  "Unrecognized theme format. Harbor imports its own themes plus Base16, Spicetify, and Kodi color files.":
    "صيغة المظهر غير معروفة. Harbor يستورد مظاهره، وملفات الألوان من Base16 وSpicetify وKodi.",
  "Could not reach the theme library.": "ما قدرنا نوصل لمكتبة المظاهر.",
  "Download failed.": "ما نجح التنزيل.",
  "Could not save your rating.": "ما قدرنا نحفظ تقييمك.",
  "Upload failed.": "ما نجح الرفع.",
  "Could not change visibility.": "ما قدرنا نغيّر الظهور.",
  "Could not delete.": "ما قدرنا نحذف.",
  "Could not serialize profile (a value may be circular).": "ما قدرنا نحفظ الترتيب لأن فيه قيمة غير صالحة.",
  "Your browser's storage is full. Remove custom icons or delete profiles to free up space, then try again.":
    "امتلأت مساحة الحفظ. احذف أيقونات خاصة أو ترتيبات قديمة، وجرّب مرة ثانية.",
  "Save failed for an unknown reason.": "ما نجح الحفظ، والسبب غير معروف.",
  "Not valid JSON. The file may be corrupted.": "الملف غير صالح، ويمكن يكون تالف.",
  "File is not a Harbor layout profile.": "هذا الملف مو ترتيب مشغّل من Harbor.",
  "Profile file has no chrome config.": "ملف الترتيب ناقص.",
  "Even after auto-shrinking this image is still too big to store. Try one with a tighter crop.":
    "صغّرنا الصورة ولسا كبيرة على الحفظ. جرّب صورة مقصوصة أكثر.",

  // calendar and alerts
  "Couldn't load your library": "ما قدرنا نحمّل مكتبتك",
  "No URL configured": "ما فيه رابط محدد",
  "Unknown webhook kind": "نوع التنبيه غير معروف",
  "Sending failed. Check the link and try again.": "ما نجح الإرسال. تأكد من الرابط وجرّب مرة ثانية.",

  // Letterboxd
  "Unexpected manifest from Stremboxd.": "وصلنا رد غير متوقع من Stremboxd.",
  "No catalogs returned for this configuration.": "ما رجعت أي قوائم بهذي الإعدادات.",
  "Letterboxd did not return a watchlist for this username. Check the username is correct and public.":
    "Letterboxd ما رجّع قائمة مشاهدة لهذا الاسم. تأكد إن الاسم صحيح والحساب عام.",
  "Invalid configuration.": "الإعدادات غير صحيحة.",
  "Could not reach Stremboxd. Check your connection.": "ما قدرنا نوصل لـ Stremboxd. تأكد من اتصالك.",
  "Unexpected response from Stremboxd.": "وصلنا رد غير متوقع من Stremboxd.",
  "Could not reach Stremboxd.": "ما قدرنا نوصل لـ Stremboxd.",

  // live TV
  "HTTP 401: bad username or password. Check the URL credentials with your provider.":
    "اسم المستخدم أو كلمة المرور غلط (401). راجع البيانات مع مزوّدك.",
  "HTTP 403: your IP or device is blocked from this playlist. Some providers geo-restrict or device-limit accounts.":
    "المزوّد حاجب جهازك أو شبكتك عن هذي القائمة (403). بعض المزوّدين يحددون الدولة أو عدد الأجهزة.",
  "HTTP 404: playlist URL not found on this server. Check the URL for typos.":
    "القائمة مو موجودة على هذا العنوان (404). تأكد من الرابط.",
  "HTTP 429: provider is rate-limiting your account. Wait a minute and try again.":
    "المزوّد خفّف الطلبات على حسابك (429). انتظر دقيقة وجرّب مرة ثانية.",
  "HTTP 503: provider is refusing service right now. Most common cause: account is at its max-connections limit (other devices/players still logged in). Close other sessions, or contact your provider if the credentials are valid.":
    "المزوّد رافض الخدمة الحين (503). غالبًا حسابك وصل حد الأجهزة. سكّر الأجهزة الثانية، أو كلّم مزوّدك إذا بياناتك صحيحة.",
  "Could not resolve playlist hostname. Check the URL for typos.": "ما لقينا سيرفر القائمة. تأكد من الرابط.",
  "Playlist server refused the connection.": "سيرفر القائمة رفض الاتصال.",
  "Playlist server reset the connection. Some providers reject generic clients; try with their official app to confirm credentials work.":
    "سيرفر القائمة قطع الاتصال. بعض المزوّدين يرفضون البرامج العامة، فجرّب تطبيقهم وتأكد إن بياناتك شغّالة.",
  "Playlist server returned an empty body": "سيرفر القائمة رد برد فاضي",
  "No EPG URL available for this playlist": "ما فيه رابط دليل برامج لهذي القائمة",
  "EPG endpoint returned no programs": "رابط الدليل ما رجّع أي برامج",
  "EPG source has no URL.": "مصدر الدليل ما له رابط.",
  "Playlist source has no URL.": "مصدر القائمة ما له رابط.",
  "Xtream credentials are incomplete. Check the server URL, username, and password.":
    "بيانات Xtream ناقصة. تأكد من رابط السيرفر واسم المستخدم وكلمة المرور.",
  "That does not look like a playlist URL. Use an http(s) M3U link or Xtream server.":
    "هذا ما يبدو رابط قائمة قنوات. استخدم رابط M3U أو سيرفر Xtream.",
  "Logged in to the Xtream server, but it returned no live channels. The account may have no active package.":
    "دخلنا سيرفر Xtream وما رجّع أي قنوات. يمكن الحساب ما فيه باقة شغّالة.",
  "Playlist parsed but contained no channels.": "قرينا القائمة وما فيها أي قناة.",
  "Provider returned a webpage instead of data. The account may be expired, or this is not an Xtream server.":
    "المزوّد رد بصفحة ويب بدل البيانات. يمكن الحساب منتهي، أو هذا مو سيرفر Xtream.",
  "Provider returned a non-JSON response. The account may be expired, or this is not an Xtream server.":
    "رد المزوّد غير مفهوم. يمكن الحساب منتهي، أو هذا مو سيرفر Xtream.",
  "Xtream login did not return account info. Check the server URL.": "سيرفر Xtream ما رجّع بيانات الحساب. تأكد من الرابط.",
  "Xtream rejected these credentials (auth failed). Check the server URL, username, and password.":
    "سيرفر Xtream رفض البيانات. تأكد من رابط السيرفر واسم المستخدم وكلمة المرور.",
  "This Xtream account is expired.": "حساب Xtream هذا منتهي.",
  "This Xtream account is banned by the provider.": "المزوّد حاظر حساب Xtream هذا.",
  "This Xtream account is disabled by the provider.": "المزوّد موقف حساب Xtream هذا.",

  // playing
  "The bundled streaming engine is not running. Direct torrent play needs the desktop app.":
    "محرك التشغيل متوقف. تشغيل التورنت مباشرة يحتاج برنامج سطح المكتب.",
  "Could not start the local stream proxy. Pick another stream.": "ما قدرنا نجهّز هذا المصدر. اختر مصدر ثاني.",
  "This source isn't ready on your debrid yet. Try it again in a moment or pick another.":
    "المصدر لسا ما جهز في خدمة الديبريد. جرّبه بعد شوي أو اختر غيره.",
  "Your debrid service doesn't support queueing torrents from Harbor yet.": "خدمة الديبريد عندك ما تدعم إضافة التورنت من Harbor.",
  "Couldn't load streams. Check your addons and connection.": "ما قدرنا نحمّل المصادر. تأكد من إضافاتك واتصالك.",
  "No PiP session. Closing.": "ما فيه فيديو للنافذة العائمة. بتتسكّر الحين.",
  "the player closed": "المشغّل تسكّر",
  "Download canceled": "انلغى التنزيل",
  "Save dialog failed": "ما انفتحت نافذة الحفظ",
  "Clip save failed": "ما انحفظ المقطع",
  "Frame grab failed": "ما انحفظت اللقطة",
  "GIF export failed": "ما انحفظت صورة GIF",
  "video not ready": "الفيديو لسا ما جهز",
  "encode failed": "ما نجح التحويل",
  "no usable model": "ما فيه نموذج متاح الحين",
  "timed out, hit Restart engine": "تأخر الرد، اضغط «أعد تشغيل المحرك»",
  "Something went wrong reaching the update server.": "ما قدرنا نوصل لسيرفر التحديثات.",
  "the protected connection (VPN / proxy) is not available": "الاتصال المحمي (VPN أو بروكسي) غير متاح",
  "No player log yet. Play something first, then export.": "ما فيه سجل للمشغّل. شغّل شي أول، بعدها صدّر.",
  "already recording": "التسجيل شغّال من قبل",
  "not recording": "ما فيه تسجيل شغّال",
  "not enough playback to clip yet": "شاهد شوي زيادة عشان نقدر نقص مقطع",
  "Song identification is only supported on Windows for now": "التعرف على الأغاني متاح على ويندوز بس",
  "Multiview is currently Windows-only": "تعدد الشاشات متاح على ويندوز بس",
  "Frame generation is not installed yet": "توليد الفريمات لسا ما تركّب",
  "Upscaling shaders are not installed yet": "ملفات رفع الدقة لسا ما تركّبت",
  "Couldn't reach the device. Check it's on the same Wi-Fi as your computer.":
    "ما قدرنا نوصل للجهاز. تأكد إنه على نفس شبكة الواي فاي.",
  "Device dropped the connection. It may be busy with another app, asleep, or another phone is already casting to it. Wake the screen, stop other casts, and try again.":
    "الجهاز قطع الاتصال. يمكن مشغول أو نايم أو جوال ثاني يعرض عليه. شغّل الشاشة، وأوقف العرض الثاني، وجرّب مرة ثانية.",
  "Device refused the connection. Try restarting it.": "الجهاز رفض الاتصال. جرّب تعيد تشغيله.",
  "Secure handshake failed. Make sure the TV is on the same network, and update its firmware if this keeps happening.":
    "ما نجح الاتصال الآمن. تأكد إن التلفزيون على نفس الشبكة، وحدّث نظامه إذا تكرر.",
  "AirPlay 404 — this device doesn't actually support AirPlay's legacy /play endpoint (common for Sonos and some non-Apple speakers that advertise AirPlay but only work with the AirPlay 2 pairing protocol). Try the DLNA / UPnP entry for this device, or use a Chromecast / Roku.":
    "هذا الجهاز ما يدعم تشغيل الفيديو عبر AirPlay. جرّب اسمه الثاني (DLNA)، أو استخدم Chromecast أو Roku.",
  "No active Chromecast session": "ما فيه عرض شغّال على Chromecast",
  "Receiver did not return session info": "الجهاز ما رد ببيانات العرض",

  "Harbor's peer-to-peer engine is warming up. This clears on its own in a few seconds, then Play works.":
    "محرك التورنت يجهّز نفسه. ثواني ويخلص، وبعدها يشتغل زر التشغيل.",
  "This stream isn't cached on your debrid yet. Try a different one from the list.": "هذا المصدر لسا ما جهز في الديبريد. اختر غيره من القائمة.",
  "Your debrid is still adding this torrent. Give it 30-60s and hit Play again, or pick a cached source from the list.":
    "الديبريد لسا يضيف هذا التورنت. انتظر 30 إلى 60 ثانية وشغّل مرة ثانية، أو اختر مصدر جاهز.",
  "Your debrid took too long to respond. Hit Play again, or try another stream.": "الديبريد تأخر في الرد. شغّل مرة ثانية أو جرّب مصدر ثاني.",
  "Your debrid couldn't fetch this torrent (no seeders). Pick a different source.": "الديبريد ما قدر يجيب هذا التورنت لأن ما فيه مشاركين. اختر مصدر ثاني.",
  "Your debrid hit an error on this torrent. Pick a different source.": "صار خطأ في الديبريد مع هذا التورنت. اختر مصدر ثاني.",
  "Your debrid served a placeholder/error video instead of the real file. Pick another stream.": "الديبريد عطانا فيديو خطأ بدل الملف الأصلي. اختر مصدر ثاني.",
  "None of your debrid services could deliver a working file. Pick another stream.": "ولا خدمة ديبريد عندك جابت ملف شغّال. اختر مصدر ثاني.",
  "None of your debrid services could resolve this stream. Try a different one.": "ولا خدمة ديبريد عندك قدرت تجهّز هذا المصدر. جرّب غيره.",
  "Add a debrid provider in Settings first.": "أضف خدمة ديبريد من الإعدادات أول.",
  "Remote streaming server unreachable. Strict mode is on, so local fallback is disabled.":
    "ما قدرنا نوصل لسيرفر التشغيل البعيد. الوضع الصارم شغّال، فما نرجع للمحرك المحلي.",
  "Remote streaming server unreachable. Check the address in Settings > P2P & servers and that the server machine is online.":
    "ما قدرنا نوصل لسيرفر التشغيل البعيد. راجع عنوانه في إعدادات التورنت والسيرفرات، وتأكد إن جهازه شغّال.",
  "Couldn't reach any peers for this torrent. If this keeps happening, your network or ISP is likely blocking torrents (the local port doesn't matter) - use a debrid service or a VPN.":
    "ما لقينا أي مشارك لهذا التورنت. إذا تكرر، فغالبًا شبكتك أو مزوّد الإنترنت يحجب التورنت. استخدم خدمة ديبريد أو VPN.",
  "Direct torrent streaming is turned off. Turn it on in Settings > P2P & servers to stream torrents without a debrid.":
    "تشغيل التورنت المباشر مقفّل. شغّله من إعدادات التورنت والسيرفرات عشان يشتغل بدون ديبريد.",
  "This stream has no playable source.": "هذا المصدر ما فيه شي يشتغل.",
  "This addon isn't fully configured. Open its setup page and finish the wizard.": "هذي الإضافة ما اكتمل إعدادها. افتح صفحة الإعداد وكمّل الخطوات.",
  "This source only opens in an external browser, not in Harbor's player.": "هذا المصدر يفتح في المتصفح بس، مو في مشغّل Harbor.",
  "This is a YouTube link, not a video file. Open it in a browser instead.": "هذا رابط YouTube مو ملف فيديو. افتحه في المتصفح.",
  "This is a raw NZB file. It needs SABnzbd or NZBGet to download first, then play.": "هذا ملف NZB خام. يحتاج SABnzbd أو NZBGet ينزّله أول، بعدها يشتغل.",
  "Your debrid key was rejected. Check it in Settings.": "الديبريد رفض مفتاحك. راجعه في الإعدادات.",
  "Your debrid subscription has expired.": "اشتراكك في الديبريد انتهى.",
  "The debrid service is rate-limiting us. Try again in a moment.": "الطلبات على الديبريد كثيرة. جرّب بعد شوي.",
  "Cancelled.": "انلغى.",
  "RuntimeError": "صار خطأ في البرنامج",
  "Unhandled promise rejection.": "خطأ داخلي ما له تفاصيل.",
  "Codec not supported in WebView2. Falling back is required, or pick a different stream.": "ترميز هذا الفيديو غير مدعوم هنا. اختر مصدر ثاني.",
  "This format isn't playable here. Try a different stream or wait for the mpv backend.": "هذي الصيغة ما تشتغل هنا. جرّب مصدر ثاني.",
  "Network error while loading the video.": "انقطع الاتصال وإحنا نحمّل الفيديو.",
  "Playback failed.": "ما اشتغل الفيديو.",
  "mpv plays in its own window. Controls remain here.": "الفيديو في نافذة mpv لحاله، وأزرار التحكم هنا.",

  // watching together
  "The watch together relay is over its daily limit right now. Try again later, or point it at another relay in Settings.":
    "مُرحّل المشاهدة الجماعية وصل حده اليومي. جرّب بعدين، أو حط مُرحّل ثاني من الإعدادات.",
  "The relay is reachable but refused the room, most likely over its daily limit. Try again later, or switch relays in Settings.":
    "المُرحّل شغّال بس رفض الغرفة، وغالبًا وصل حده اليومي. جرّب بعدين، أو غيّر المُرحّل من الإعدادات.",
  "The watch together relay is unreachable. Check the relay URL in Settings or your connection.":
    "ما قدرنا نوصل لمُرحّل المشاهدة الجماعية. تأكد من رابطه في الإعدادات ومن اتصالك.",
  "Relay deploy is only available in the Harbor desktop app. Open Harbor outside the browser to continue.":
    "نشر المُرحّل متاح في برنامج سطح المكتب بس. افتح Harbor برّا المتصفح عشان تكمّل.",
  "Could not reach the relay.": "ما قدرنا نوصل للمُرحّل.",
  "This Cloudflare account doesn't have a workers.dev subdomain yet.": "حساب Cloudflare هذا ما عنده نطاق workers.dev.",
  "Cloudflare request failed": "ما نجح الطلب من Cloudflare",
};

export default problems;
