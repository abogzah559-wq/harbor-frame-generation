/**
 * Everything that counts something. `{n|one|two|3–10|11 and more}`: see
 * ../../plural.ts.
 */
const counts: Record<string, string> = {
  // time
  "{n} min": "{n|دقيقة|دقيقتين|# دقائق|# دقيقة}",
  "{h} hours": "{h|ساعة|ساعتين|# ساعات|# ساعة}",
  "{h} hours {m} min": "{h|ساعة|ساعتين|# ساعات|# ساعة} و{m|دقيقة|دقيقتين|# دقائق|# دقيقة}",
  "{n} minutes ago": "قبل {n|دقيقة|دقيقتين|# دقائق|# دقيقة}",
  "{n} hours ago": "قبل {n|ساعة|ساعتين|# ساعات|# ساعة}",
  "{n} days ago": "قبل {n|يوم|يومين|# أيام|# يوم}",
  "{count} days ago": "قبل {count|يوم|يومين|# أيام|# يوم}",
  "{n} weeks ago": "قبل {n|أسبوع|أسبوعين|# أسابيع|# أسبوع}",
  "{n} months ago": "قبل {n|شهر|شهرين|# أشهر|# شهر}",
  "{count} months ago": "قبل {count|شهر|شهرين|# أشهر|# شهر}",
  "{n} years ago": "قبل {n|سنة|سنتين|# سنوات|# سنة}",
  "{h}h ago": "قبل {h|ساعة|ساعتين|# ساعات|# ساعة}",
  "{d}d ago": "قبل {d|يوم|يومين|# أيام|# يوم}",
  "in {d} days": "بعد {d|يوم|يومين|# أيام|# يوم}",
  "in {n} weeks": "بعد {n|أسبوع|أسبوعين|# أسابيع|# أسبوع}",
  "{n}d left": "باقي {n|يوم|يومين|# أيام|# يوم}",
  "{n}m left": "باقي {n|دقيقة|دقيقتين|# دقائق|# دقيقة}",
  "{h}h left": "باقي {h|ساعة|ساعتين|# ساعات|# ساعة}",
  "{m}m left": "باقي {m|دقيقة|دقيقتين|# دقائق|# دقيقة}",
  "{s}s left": "باقي {s|ثانية|ثانيتين|# ثواني|# ثانية}",
  "{h}h {m}m left": "باقي {h|ساعة|ساعتين|# ساعات|# ساعة} و{m|دقيقة|دقيقتين|# دقائق|# دقيقة}",
  "Up next in {s}s": "التالي بعد {s|ثانية|ثانيتين|# ثواني|# ثانية}",
  "Wait {n} seconds": "انتظر {n|ثانية|ثانيتين|# ثواني|# ثانية}",
  "{word} {n} seconds": "{word} {n|ثانية|ثانيتين|# ثواني|# ثانية}",
  "{word} {n} seconds. Hold for options": "{word} {n|ثانية|ثانيتين|# ثواني|# ثانية}. اضغط مطوّلًا للخيارات",
  "{word} {n}s · hold for options": "{word} {n|ثانية|ثانيتين|# ثواني|# ثانية} · اضغط مطوّلًا للخيارات",
  "Back {n} seconds": "رجوع {n|ثانية|ثانيتين|# ثواني|# ثانية}",
  "Forward {n} seconds": "تقديم {n|ثانية|ثانيتين|# ثواني|# ثانية}",
  "{n} hr": "{n|ساعة|ساعتين|# ساعات|# ساعة}",
  "{n} years": "{n|سنة|سنتين|# سنوات|# سنة}",
  "{length} before": "قبلها بمدة {length}",
  "{n} min lead": "تنبيه قبلها بـ {n|دقيقة|دقيقتين|# دقائق|# دقيقة}",
  "Last synced {n}s ago.": "آخر مزامنة قبل {n|ثانية|ثانيتين|# ثواني|# ثانية}.",
  "Most stars gained in the last {n} days, counted on this device each time you open Harbor.":
    "أكثر الإضافات اللي زادت نجومها في آخر {n|يوم|يومين|# أيام|# يوم}، والحساب على جهازك كل ما فتحت Harbor.",

  // titles and episodes
  "{n} items": "{n|عنصر واحد|عنصرين|# عناصر|# عنصر}",
  "{count} items": "{count|عنصر واحد|عنصرين|# عناصر|# عنصر}",
  "{n} titles": "{n|عمل واحد|عملين|# أعمال|# عمل}",
  "{n} films": "{n|فلم واحد|فلمين|# أفلام|# فلم}",
  "{n} film": "{n|فلم واحد|فلمين|# أفلام|# فلم}",
  "{count} films": "{count|فلم واحد|فلمين|# أفلام|# فلم}",
  "{n} episodes": "{n|حلقة وحدة|حلقتين|# حلقات|# حلقة}",
  "{n} episode": "{n|حلقة وحدة|حلقتين|# حلقات|# حلقة}",
  "{n} eps": "{n|حلقة وحدة|حلقتين|# حلقات|# حلقة}",
  "+{n} ep": "+{n|حلقة|حلقتين|# حلقات|# حلقة}",
  "{n} seasons": "{n|موسم واحد|موسمين|# مواسم|# موسم}",
  "{n} episodes · {file}": "{n|حلقة وحدة|حلقتين|# حلقات|# حلقة} · {file}",
  "{n} episodes on disk": "{n|حلقة وحدة|حلقتين|# حلقات|# حلقة} على الجهاز",
  "{n} new episodes since you last watched": "{n|حلقة جديدة|حلقتين جديدة|# حلقات جديدة|# حلقة جديدة} من آخر مرة شاهدت",
  "{label} · {n} collections": "{label} · {n|مجموعة وحدة|مجموعتين|# مجموعات|# مجموعة}",
  "Showing {shown} of {total} movies. Search to find the rest.":
    "تشوف {shown} من {total|فلم|فلمين|# أفلام|# فلم}. ابحث عشان تلقى الباقي.",
  "Showing {shown} of {total} shows. Search to find the rest.":
    "تشوف {shown} من {total|مسلسل|مسلسلين|# مسلسلات|# مسلسل}. ابحث عشان تلقى الباقي.",
  "You've reached the end · {count} titles": "وصلت للنهاية · {count|عمل واحد|عملين|# أعمال|# عمل}",
  "Exported {n} titles": "انحفظ {n|عمل واحد|عملين|# أعمال|# عمل}",
  "{n} titles need review — help us identify them.":
    "{n|عمل واحد يحتاج مراجعة|عملين تحتاج مراجعة|# أعمال تحتاج مراجعة|# عمل يحتاج مراجعة}. ساعدنا نتعرف عليها.",
  "Remove {n} items from your library? Files on your disk are not deleted.":
    "تحذف {n|عنصر واحد|عنصرين|# عناصر|# عنصر} من مكتبتك؟ الملفات اللي على جهازك ما تنحذف.",
  "{n} / {max} items": "{n} من {max|عنصر|عنصرين|# عناصر|# عنصر}",
  "{n} / {max} lists": "{n} من {max|قائمة|قائمتين|# قوائم|# قائمة}",
  "{count} picks ready": "{count|اختيار جاهز|اختيارين جاهزة|# اختيارات جاهزة|# اختيار جاهز}",
  "Show {n} more reviews": "اعرض {n|مراجعة ثانية|مراجعتين زيادة|# مراجعات زيادة|# مراجعة زيادة}",
  "Fetching {n} items…": "أجيب {n|عنصر واحد|عنصرين|# عناصر|# عنصر}…",
  "Checking {n} items…": "أفحص {n|عنصر واحد|عنصرين|# عناصر|# عنصر}…",
  "{n} items need repair.": "{n|عنصر واحد يحتاج إصلاح|عنصرين تحتاج إصلاح|# عناصر تحتاج إصلاح|# عنصر يحتاج إصلاح}.",
  "Found {n} .nfo file in this folder.": "لقينا {n|ملف .nfo واحد|ملفين .nfo|# ملفات .nfo|# ملف .nfo} في المجلد.",
  "{shown} of {total} file from your computer": "{shown} من {total|ملف|ملفين|# ملفات|# ملف} على جهازك",
  "{shown} of {total} files from your computer": "{shown} من {total|ملف|ملفين|# ملفات|# ملف} على جهازك",
  "Add {n} titles from your Harbor watchlist to Trakt? Trakt skips any it already has.":
    "تضيف {n|عمل واحد|عملين|# أعمال|# عمل} من قائمة مشاهدتك في Harbor إلى Trakt؟ اللي موجود عنده من قبل يتخطاه.",
  "Add {n} titles from your Trakt watchlist to Harbor?":
    "تضيف {n|عمل واحد|عملين|# أعمال|# عمل} من قائمة مشاهدتك في Trakt إلى Harbor؟",
  "Nothing to send. All {n} watchlist items are anime, which Trakt can't track.":
    "ما فيه شي ينرسل. كل اللي في قائمة المشاهدة ({n}) أنمي، وTrakt ما يتابع الأنمي.",
  "{n} anime titles will be left out (Trakt has no IDs for them).":
    "{n|أنمي واحد ينترك|أنميين تنترك|# أنميات تنترك|# أنمي ينترك} (Trakt ما عنده معرّفات لها).",
  "{count} frames stored. Wiping rebuilds them next time you watch.":
    "محفوظ {count|لقطة وحدة|لقطتين|# لقطات|# لقطة}. لو مسحتها تنبني من جديد لما تشاهد.",
  "{n} frames stored. Wiping rebuilds them next time you watch.":
    "محفوظ {n|لقطة وحدة|لقطتين|# لقطات|# لقطة}. لو مسحتها تنبني من جديد لما تشاهد.",

  // sources and addons
  "{n} source": "{n|مصدر واحد|مصدرين|# مصادر|# مصدر}",
  "{n} sources": "{n|مصدر واحد|مصدرين|# مصادر|# مصدر}",
  "{n} sources available": "{n|مصدر واحد متاح|مصدرين متاحة|# مصادر متاحة|# مصدر متاح}",
  "{n} source across {count} addons": "{n|مصدر واحد|مصدرين|# مصادر|# مصدر} من {count|إضافة وحدة|إضافتين|# إضافات|# إضافة}",
  "{n} sources across {count} addons": "{n|مصدر واحد|مصدرين|# مصادر|# مصدر} من {count|إضافة وحدة|إضافتين|# إضافات|# إضافة}",
  "{n} addons": "{n|إضافة وحدة|إضافتين|# إضافات|# إضافة}",
  "{n} addons still loading": "{n|إضافة وحدة لسا تحمّل|إضافتين لسا تحمّل|# إضافات لسا تحمّل|# إضافة لسا تحمّل}",
  "Harbor asked {n} addons and got nothing back": "سألنا {n|إضافة وحدة|إضافتين|# إضافات|# إضافة} وما رجع شي",
  "Show {n} more addons": "اعرض {n|إضافة ثانية|إضافتين زيادة|# إضافات زيادة|# إضافة زيادة}",
  "You've reached the end · {n} addons": "وصلت للنهاية · {n|إضافة وحدة|إضافتين|# إضافات|# إضافة}",
  "Clear the search to see all {n} installed.": "امسح البحث عشان تشوف كل اللي ركّبته ({n}).",
  "Searching {count} sources…": "أبحث في {count|مصدر واحد|مصدرين|# مصادر|# مصدر}…",
  "{n} cached": "{n|واحد جاهز فورًا|اثنين جاهزة فورًا|# جاهزة فورًا|# جاهز فورًا}",
  "{n} streams from {addons}": "{n|رابط واحد|رابطين|# روابط|# رابط} من {addons}",
  "{n} left after removing duplicates": "بقي {n} بعد حذف المكرر",
  "{n} seeders": "{n|مشارك واحد|مشاركين اثنين|# مشاركين|# مشارك}",
  "{n} seeders or more": "{n|مشارك|مشاركين|# مشاركين|# مشارك} أو أكثر",
  "{n} providers": "{n|مزوّد واحد|مزوّدين|# مزوّدين|# مزوّد}",
  "{n} services need attention": "{n|خدمة وحدة تحتاج انتباه|خدمتين تحتاج انتباه|# خدمات تحتاج انتباه|# خدمة تحتاج انتباه}",
  "{n} service needs attention": "{n|خدمة وحدة تحتاج انتباه|خدمتين تحتاج انتباه|# خدمات تحتاج انتباه|# خدمة تحتاج انتباه}",
  "Health for {n} services below": "حالة {n|الخدمة|الخدمتين|الـ # خدمات|الـ # خدمة} تحت",
  "Health for {n} service": "حالة {n|خدمة وحدة|خدمتين|# خدمات|# خدمة}",
  "Health for {n} services": "حالة {n|خدمة وحدة|خدمتين|# خدمات|# خدمة}",
  "Harbor dropped {n} suspicious or mismatched results.":
    "Harbor استبعد {n|نتيجة وحدة مشبوهة أو ما تطابق|نتيجتين مشبوهة أو ما تطابق|# نتائج مشبوهة أو ما تطابق|# نتيجة مشبوهة أو ما تطابق}.",
  "{n} playable files": "{n|ملف واحد يشتغل|ملفين تشتغل|# ملفات تشتغل|# ملف يشتغل}",
  "Rising · +{n} star in 24h": "في صعود · +{n|نجمة|نجمتين|# نجوم|# نجمة} خلال 24 ساعة",
  "Rising · +{n} stars in 24h": "في صعود · +{n|نجمة|نجمتين|# نجوم|# نجمة} خلال 24 ساعة",
  "{count} community ratings on stremio-addons.net":
    "{count|تقييم واحد|تقييمين|# تقييمات|# تقييم} من الناس في stremio-addons.net",
  "Connected — {n} catalogs available": "متصل، وعندك {n|قائمة وحدة|قائمتين|# قوائم|# قائمة}",

  // channels
  "{n} channels": "{n|قناة وحدة|قناتين|# قنوات|# قناة}",
  "Search {n} channels": "ابحث في {n|قناة وحدة|قناتين|# قنوات|# قناة}",
  "Search {n} favorites": "ابحث في {n|قناة مفضلة|قناتين مفضلة|# قنوات مفضلة|# قناة مفضلة}",
  "Search {n} EPG channels": "ابحث في {n|قناة وحدة|قناتين|# قنوات|# قناة} من الدليل",
  "Showing first {shown} of {total} channels. Use search or a category to narrow down.":
    "تشوف أول {shown} من {total|قناة|قناتين|# قنوات|# قناة}. استخدم البحث أو اختر قسم.",
  "sports.customize.selected": "اخترت {n|بطولة وحدة|بطولتين|# بطولات|# بطولة}",
  "+{n} more events": "+{n|حدث ثاني|حدثين|# أحداث|# حدث}",

  // people, awards, reviews
  "{n} people": "{n|شخص واحد|شخصين|# أشخاص|# شخص}",
  "{n} genres": "{n|تصنيف واحد|تصنيفين|# تصنيفات|# تصنيف}",
  "{n} countries": "{n|دولة وحدة|دولتين|# دول|# دولة}",
  "{n} languages": "{n|لغة وحدة|لغتين|# لغات|# لغة}",
  "{n} votes": "{n|صوت واحد|صوتين|# أصوات|# صوت}",
  "{n} watching": "{n|شخص يشاهد|شخصين يشاهدون|# أشخاص يشاهدون|# شخص يشاهد}",
  "{n} awards": "{n|جائزة وحدة|جائزتين|# جوائز|# جائزة}",
  "{n} wins": "{n|فوز واحد|فوزين|# مرات فوز|# فوز}",
  "{n} winners": "{n|فائز واحد|فائزين|# فائزين|# فائز}",
  "{n} nominations": "{n|ترشيح واحد|ترشيحين|# ترشيحات|# ترشيح}",
  "{n} {award} wins": "{n|جائزة|جائزتين|# جوائز|# جائزة} {award}",
  "{n} {award} nominations": "{n|ترشيح|ترشيحين|# ترشيحات|# ترشيح} {award}",
  "+{n} more awards": "+{n|جائزة ثانية|جائزتين زيادة|# جوائز زيادة|# جائزة زيادة}",
  "{n} ceremonies": "{n|حفل واحد|حفلين|# حفلات|# حفل}",
  "{n} recorded winners": "{n|فائز واحد مسجّل|فائزين مسجّلين|# فائزين مسجّلين|# فائز مسجّل}",
  "{n} categories": "{n|فئة وحدة|فئتين|# فئات|# فئة}",
  "View all {n} winners": "شوف كل الفائزين ({n})",
  "Any of your {n} tracked people": "أي واحد من اللي تتابعهم ({n})",
  "Any of the {n} people you follow": "أي واحد من اللي تتابعهم ({n})",
  "Rate {n} stars": "قيّم بـ {n|نجمة وحدة|نجمتين|# نجوم|# نجمة}",
  "{from} to {to} stars": "من {from} إلى {to} نجوم",

  // settings and tools
  "{n} tabs locked": "{n|تبويب واحد مقفول|تبويبين مقفولة|# تبويبات مقفولة|# تبويب مقفول}",
  "{n} tabs require this profile's PIN.":
    "{n|تبويب واحد يطلب|تبويبين تطلب|# تبويبات تطلب|# تبويب يطلب} الرمز السري لهذا الملف الشخصي.",
  "{n} tab": "{n|تبويب واحد|تبويبين|# تبويبات|# تبويب}",
  "{n} tabs": "{n|تبويب واحد|تبويبين|# تبويبات|# تبويب}",
  "{n} option": "{n|خيار واحد|خيارين|# خيارات|# خيار}",
  "{n} options": "{n|خيار واحد|خيارين|# خيارات|# خيار}",
  "{n} options active": "{n|خيار واحد مفعّل|خيارين مفعّلة|# خيارات مفعّلة|# خيار مفعّل}",
  "{n} lines skipped (not valid)": "تخطينا {n|سطر واحد|سطرين|# أسطر|# سطر} لأنها غير صحيحة",
  "{n} lines": "{n|سطر واحد|سطرين|# أسطر|# سطر}",
  "{n} chars": "{n|حرف واحد|حرفين|# أحرف|# حرف}",
  "{n} characters": "{n|حرف واحد|حرفين|# أحرف|# حرف}",
  "{n} avatars across film, TV, and anime.": "{n|صورة وحدة|صورتين|# صور|# صورة} من الأفلام والمسلسلات والأنمي.",
  "{n} score badges enabled.": "{n|شارة تقييم مفعّلة|شارتين تقييم مفعّلة|# شارات تقييم مفعّلة|# شارة تقييم مفعّلة}.",
  "Careful — you have {n} unsaved changes.": "انتبه، عندك {n|تغيير ما انحفظ|تغييرين ما انحفظت|# تغييرات ما انحفظت|# تغيير ما انحفظ}.",
  "{n} settings will be restored to what they were when you opened Settings.":
    "{n|إعداد واحد بيرجع مثل ما كان|إعدادين بترجع مثل ما كانت|# إعدادات بترجع مثل ما كانت|# إعداد بيرجع مثل ما كان} لما فتحت الإعدادات.",
  "{n} section fixes. Reset all": "{n|تصحيح واحد|تصحيحين|# تصحيحات|# تصحيح}. صفّر الكل",
  "{n} tracker request blocked this session. Harbor itself sends zero telemetry.":
    "انحجب {n|طلب تتبع واحد|طلبين تتبع|# طلبات تتبع|# طلب تتبع} في هذي الجلسة. Harbor نفسه ما يرسل أي بيانات عنك.",
  "{n} tracker requests blocked this session. Harbor itself sends zero telemetry.":
    "انحجب {n|طلب تتبع واحد|طلبين تتبع|# طلبات تتبع|# طلب تتبع} في هذي الجلسة. Harbor نفسه ما يرسل أي بيانات عنك.",
  "{count} tracker request blocked this session. Harbor itself sends zero telemetry.":
    "انحجب {count|طلب تتبع واحد|طلبين تتبع|# طلبات تتبع|# طلب تتبع} في هذي الجلسة. Harbor نفسه ما يرسل أي بيانات عنك.",
  "{used} / {limit} requests today.": "{used} من {limit|طلب|طلبين|# طلبات|# طلب} اليوم.",
  "At most {n} files.": "الحد الأعلى {n|ملف واحد|ملفين|# ملفات|# ملف}.",
  "PNG, JPG, WebP, GIF, MP4, WebM or MOV. Up to {n} files, 100 MB each.":
    "PNG أو JPG أو WebP أو GIF أو MP4 أو WebM أو MOV. لحد {n|ملف واحد|ملفين|# ملفات|# ملف}، وكل ملف 100 MB.",
  "{n} downloads": "{n|تنزيلة وحدة|تنزيلتين|# تنزيلات|# تنزيل}",
  "{count} downloading": "{count|ملف واحد ينزل|ملفين تنزل|# ملفات تنزل|# ملف ينزل}",
  "Browse all {n} themes. Apply with one click.": "تصفح {n|المظهر|المظهرين|الـ # مظاهر|الـ # مظهر}، وطبّق بضغطة.",
  "{n} themes. Click Apply on any card to use it.":
    "{n|مظهر واحد|مظهرين|# مظاهر|# مظهر}. اضغط «تطبيق» على أي بطاقة عشان تستخدمه.",
  "{n} experimental themes copied from other apps. Click to explore.":
    "{n|مظهر تجريبي منسوخ|مظهرين تجريبية منسوخة|# مظاهر تجريبية منسوخة|# مظهر تجريبي منسوخ} من تطبيقات ثانية. اضغط وشوفها.",
  "{n} icons, or upload your own": "{n|أيقونة وحدة|أيقونتين|# أيقونات|# أيقونة}، أو ارفع أيقونتك",

  // alerts sent to Discord and Telegram
  "{n} new releases for your rule “{name}”": "{n|إصدار جديد|إصدارين جديدة|# إصدارات جديدة|# إصدار جديد} حسب قاعدتك «{name}»",
  "{n} upcoming releases from your library": "{n|إصدار قريب|إصدارين قريبة|# إصدارات قريبة|# إصدار قريب} من مكتبتك",
  "{n} new upcoming releases": "{n|إصدار قريب جديد|إصدارين قريبة جديدة|# إصدارات قريبة جديدة|# إصدار قريب جديد}",
  "{n} upcoming releases from your Trakt watchlist":
    "{n|إصدار قريب|إصدارين قريبة|# إصدارات قريبة|# إصدار قريب} من قائمة مشاهدتك في Trakt",
  "{n} new titles on Trakt Anticipated": "{n|عمل جديد|عملين جديدة|# أعمال جديدة|# عمل جديد} في الأكثر انتظارًا على Trakt",
  "{n} new releases in your custom feed": "{n|إصدار جديد|إصدارين جديدة|# إصدارات جديدة|# إصدار جديد} في قائمتك الخاصة",
};

export default counts;
