/** Names and descriptions kept in lists in the code: rows, awards, themes, players. */
const labels: Record<string, string> = {
  // award pages
  "The Academy of Motion Picture Arts and Sciences · since 1929": "أكاديمية فنون وعلوم السينما · منذ 1929",
  "The most-watched film awards in the world. Voted on by ~10,000 working members of the film industry across 17 branches, from cinematographers to actors to costume designers.":
    "أشهر جوائز السينما وأكثرها متابعة في العالم. يصوّت لها حوالي 10,000 من العاملين في السينما في 17 تخصص، من المصورين إلى الممثلين ومصممي الأزياء.",
  "Television Academy · since 1949": "أكاديمية التلفزيون · منذ 1949",
  "Television's highest honor. Presented annually by the Television Academy for excellence in primetime programming, with categories spanning drama, comedy, limited series, and acting.":
    "أرفع جائزة في التلفزيون. تقدمها أكاديمية التلفزيون كل سنة لأفضل برامج المساء، وفئاتها تشمل الدراما والكوميديا والمسلسلات القصيرة والتمثيل.",
  "Golden Globe Foundation · since 1944": "مؤسسة غولدن غلوب · منذ 1944",
  "A sprawling celebration of both film and television. Famously loose, often the season's first major signal, and the only major awards that drink at the ceremony.":
    "احتفال كبير بالسينما والتلفزيون مع بعض. أجواؤها خفيفة، وغالبًا هي أول مؤشر كبير في موسم الجوائز.",
  "British Academy of Film and Television Arts · since 1947": "الأكاديمية البريطانية لفنون السينما والتلفزيون · منذ 1947",
  "Britain's answer to the Oscars, with a separate Television ceremony. Voted on by BAFTA's working membership of film and television professionals, often a strong predictor of Oscar outcomes.":
    "أوسكار بريطانيا، ولها حفل ثاني للتلفزيون. يصوّت لها العاملون في السينما والتلفزيون من أعضاء الأكاديمية، وكثير تتوقع نتائج الأوسكار.",
  "SAG-AFTRA · since 1995": "نقابة ممثلي الشاشة · منذ 1995",
  "The actors' awards: voted entirely by performers in the Screen Actors Guild union. Famous for the Outstanding Cast trophy, the closest thing in awards season to a 'Best Picture by performers' verdict.":
    "جوائز الممثلين: يصوّت لها الممثلون أنفسهم في نقابتهم. أشهرها جائزة أفضل طاقم تمثيل، وهي أقرب شي لـ«أفضل فيلم» برأي الممثلين.",
  "Critics Choice Association · since 1995": "رابطة اختيار النقاد · منذ 1995",
  "Voted by ~600 working film and television critics across the US and Canada. Typically tracks closely with eventual Oscar and Emmy outcomes, and announces a couple of weeks before either.":
    "يصوّت لها حوالي 600 ناقد سينما وتلفزيون في أمريكا وكندا. نتائجها غالبًا قريبة من الأوسكار وإيمي، وتطلع قبلهم بأسبوعين تقريبًا.",
  "Festival de Cannes · since 1946": "مهرجان كان · منذ 1946",
  "Held every May on the French Riviera. The Palme d'Or is arguably the most prestigious single film prize in cinema, decided by a small jury of filmmakers and actors.":
    "يُقام كل مايو على الساحل الفرنسي. والسعفة الذهبية من أرفع جوائز السينما، وتختارها لجنة صغيرة من صناع الأفلام والممثلين.",
  "Mostra Internazionale d'Arte Cinematografica · since 1932": "المعرض الدولي للفن السينمائي · منذ 1932",
  "The world's oldest film festival. The Golden Lion launches the autumn awards season every year and has become a reliable bellwether for the Oscars in the streaming era.":
    "أقدم مهرجان سينمائي في العالم. الأسد الذهبي يفتتح موسم جوائز الخريف كل سنة، وصار مؤشر قوي للأوسكار.",
  "Berlin International Film Festival · since 1951": "مهرجان برلين السينمائي الدولي · منذ 1951",
  "The most political of the big three European festivals. The Golden Bear has gone to bold, often confrontational films from across the world for over seventy years.":
    "الأكثر اهتمامًا بالسياسة بين المهرجانات الأوروبية الثلاثة الكبار. من أكثر من سبعين سنة والدب الذهبي يروح لأفلام جريئة من كل العالم.",
  "Various honors recognized in this title's award history.": "جوائز وتكريمات مختلفة حصل عليها هذا العمل.",

  // rows
  "French Cinema": "السينما الفرنسية",
  "Japanese Cinema": "السينما اليابانية",
  "Korean Cinema": "السينما الكورية",
  "Spanish-Language": "السينما الإسبانية",
  "Italian Cinema": "السينما الإيطالية",
  "German Cinema": "السينما الألمانية",
  "Swedish Cinema": "السينما السويدية",
  "Danish Cinema": "السينما الدنماركية",
  "Chinese Cinema": "السينما الصينية",
  "Indian Cinema": "السينما الهندية",
  "Portuguese-Language": "السينما البرتغالية",
  "Indian Films": "أفلام هندية",
  "Highest rated": "الأعلى تقييمًا",
  "Hidden gems": "جواهر مخفية",
  "Recent picks": "مختارات حديثة",
  "Recent releases": "إصدارات حديثة",
  "Currently airing": "يُعرض حاليًا",
  "Watching TV Shows on Simkl": "مسلسلات تشاهدها في Simkl",
  "Watching Anime on Simkl": "أنمي تشاهده في Simkl",
  "Plan to Watch Movies on Simkl": "أفلام ناوي تشاهدها في Simkl",
  "Plan to Watch TV Shows on Simkl": "مسلسلات ناوي تشاهدها في Simkl",
  "Plan to Watch Anime on Simkl": "أنمي ناوي تشاهده في Simkl",
  "Up Next on Simkl": "التالي في Simkl",
  "Simkl Trending Today": "الرائج اليوم في Simkl",
  "Your Trakt Watchlist": "قائمة مشاهدتك في Trakt",
  "Up Next on Trakt": "التالي في Trakt",
  "Trakt Recommends: Movies": "أفلام يرشحها لك Trakt",
  "Trakt Recommends: Series": "مسلسلات يرشحها لك Trakt",
  "Trending for Kids": "الرائج للأطفال",
  "G and PG Picks": "مختارات مناسبة لكل العائلة",
  "Kids TV": "مسلسلات أطفال",
  "Family TV Nights": "سهرات عائلية",
  "Adventures": "مغامرات",
  "Sing-Along and Musicals": "أفلام غنائية",
  "Animated Movies": "أفلام رسوم متحركة",
  "Family Movies": "أفلام عائلية",

  // channels
  "Broadcast networks": "القنوات العامة",
  "News": "أخبار",
  "Premium movies": "قنوات الأفلام",
  "Entertainment": "ترفيه",
  "Lifestyle & Reality": "أسلوب حياة وواقع",
  "Documentary & Discovery": "وثائقيات",
  "Rede aberta": "القنوات المفتوحة",
  "Esportes": "رياضة",
  "Broadcast": "القنوات العامة",
  "Your favorites": "قنواتك المفضلة",

  // addons
  "FEATURED": "مميز",
  "Twelve indexers, one addon, instant via debrid.": "12 مصدر في إضافة وحدة، وفوري مع الديبريد.",

  // the player
  "Missing AudD key": "ناقصك مفتاح AudD",
  "Add it in Settings → Library & metadata": "أضفه من الإعدادات ← المكتبة والبيانات",
  "Listening…": "أسمع الأغنية…",
  "Couldn't identify the song": "ما عرفنا الأغنية",
  "Song identification failed": "ما نجح التعرف على الأغنية",
  "Mode A": "الوضع A",
  "Mode B": "الوضع B",
  "Mode C": "الوضع C",
  "Mode A+A": "الوضع A+A",
  "Mode B+B": "الوضع B+B",
  "Mode C+A": "الوضع C+A",
  "Foreign": "لغة أجنبية",
  "The full transport bar Harbor ships with.": "شريط التحكم الكامل الأساسي.",
  "Title, play / pause, and a thin seek bar. Everything else hidden.": "العنوان وزر التشغيل وشريط تقديم رفيع، والباقي مخفي.",
  "End of episode": "نهاية الحلقة",
  "End of next episode": "نهاية الحلقة الجاية",
  "My layout": "ترتيبي",
  "Aired Order": "ترتيب العرض",

  // themes
  "My theme": "مظهري",
  "A short tagline shown in the picker.": "وصف قصير يظهر عند الاختيار.",
  "Imported Kodi skin palette": "ألوان مستوردة من Kodi",
  "Imported Spicetify scheme": "ألوان مستوردة من Spicetify",
  "On Custom, the builder makes a sidebar or top bar with no code. Wire items to window.harbor.navigate().":
    "في التخطيط الخاص، تبني شريط جانبي أو علوي بدون كود. اربط العناصر بـ window.harbor.navigate().",
  "Open the code editor for raw CSS, HTML and JS layered over the whole app. Everything below is fair to target.":
    "افتح محرر الكود واكتب CSS وHTML وJS فوق التطبيق كله. كل اللي تحت تقدر تعدّله.",
  "Switch the app to a view. Pass a view id below, e.g. window.harbor.navigate('movies').":
    "ينقل التطبيق إلى صفحة. مرّر معرّف الصفحة من القائمة تحت، مثل window.harbor.navigate('movies').",
  "Present on <html> while the player, play picker, or immersive Live TV is active. Use it to hide custom chrome during playback.":
    "يظهر على <html> وقت المشغّل أو اختيار المصدر أو البث المباشر بملء الشاشة. استخدمه عشان تخفي واجهتك وقت التشغيل.",
  "Page chrome (sidebar / dock / rail)": "واجهة الصفحة (الشريط الجانبي أو العلوي)",
  "Custom HTML overlay (your @html)": "طبقة HTML الخاصة فيك (@html)",
  "Modal stack (auth, profiles, etc.)": "النوافذ (الدخول، الملفات الشخصية، وغيرها)",
  "Code editor (full screen)": "محرر الكود (ملء الشاشة)",
  "sidebar, topdock, rail, stremio, minui, or custom.": "sidebar أو topdock أو rail أو stremio أو minui أو custom.",
  "flat, glass, stremio, minui, crunch, noir, or custom.": "flat أو glass أو stremio أو minui أو crunch أو noir أو custom.",
  "flat, glossy, minui, crunch, noir, or custom.": "flat أو glossy أو minui أو crunch أو noir أو custom.",
  "A font-pair id (see Typography in the studio).": "معرّف زوج الخطوط (شوف قسم الخطوط في الاستوديو).",
  "true or false. Floating orbs over the canvas.": "true أو false. كرات ضوء عائمة فوق الخلفية.",
  "Custom sidebar (replaces built-in chrome)": "شريط جانبي خاص (بدل الواجهة الأساسية)",
  "Neon Noir (drop-in .harborstyle)": "نيون نوار (ملف .harborstyle جاهز)",
  "Custom chrome theme (full sidebar)": "مظهر بواجهة خاصة (شريط جانبي كامل)",
};

export default labels;
