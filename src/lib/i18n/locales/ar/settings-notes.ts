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
    "يحتاج كرت الشاشة يفك الفيديو، وأنت مخلّي «تسريع العتاد» على المعالج.",
  "Don't turn on frame generation from Boost while SVP is on. Both would generate frames, which is heavy and looks worse.":
    "لا تشغّل توليد الفريمات من Boost و SVP شغّال: الاثنين بيولّدون فريمات، فيثقل الجهاز وتسوء الصورة.",

  // automatic subtitles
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
  "When a title has no Arabic subtitle, the selected one is translated once playback starts: with Gemini if you added a key, or with Google for free.":
    "إذا ما فيه ترجمة عربية، نترجم الترجمة المختارة أول ما يبدأ التشغيل: بـ Gemini إذا أضفت مفتاحه، أو بترجمة Google المجانية.",

  "+{n} more, search to find yours": "و{n} غيرها، ابحث عن لغتك",

  // region
  "Put {language} first?": "نخلي {language} أول لغة؟",
  "Sets it as the first language for streams and audio. The interface, titles and first subtitle language stay Arabic.":
    "تصير أول لغة لمصادر البث والصوت. الواجهة والعناوين وأول لغة للترجمة تبقى عربية.",
};

export default settingsNotes;
