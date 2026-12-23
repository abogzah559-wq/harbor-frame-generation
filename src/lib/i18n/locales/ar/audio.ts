/** Device names are Latin inside Arabic: \u2068…\u2069 keeps each one together, its
 *  brackets included, and out of the direction of the sentence. */
const audio: Record<string, string> = {
  "“{name}” isn't connected, so the sound now comes from the system default.": "«\u2068{name}\u2069» مو موصول، فحوّلنا الصوت لجهاز ويندوز الافتراضي.",
  "The saved audio device no longer exists, so the sound now comes from the system default.": "جهاز الصوت المحفوظ ما عاد موجود، فحوّلنا الصوت لجهاز ويندوز الافتراضي.",
  "The chosen audio device didn't open, so the sound now comes from the system default.": "جهاز الصوت اللي اخترته ما اشتغل، فحوّلنا الصوت لجهاز ويندوز الافتراضي.",
  "A sound effect didn't work and was turned off so the sound keeps playing.": "مؤثر الصوت ما اشتغل، فوقّفناه عشان يستمر الصوت.",
  "No sound: no audio device could be opened. Check that your speakers or headphones are connected.": "ما فيه صوت: ما قدرنا نفتح أي جهاز صوت. تأكد إن السماعة موصولة.",
  "This audio track can't be played. Try another audio track or source.": "مسار الصوت هذا ما يشتغل. جرّب مسار صوت ثاني أو مصدر ثاني.",
  "Harbor is muted in the Windows volume mixer. Settings, then Output device, can unmute it.": "هاربور مكتوم في خالط الصوت حق ويندوز. تقدر تلغي الكتم من الإعدادات، عند «جهاز الإخراج».",
  "Sound is muted": "الصوت مكتوم",
  "Saved device": "الجهاز المحفوظ",
  "“{name}” isn't connected right now. The sound comes from the system default and goes back to it once it's connected.": "«\u2068{name}\u2069» مو موصول الحين. الصوت طالع من الجهاز الافتراضي، ويرجع له لحاله إذا وصلته.",
  "The device you picked before no longer exists, which happens after a Windows or driver update. The sound comes from the system default; pick another device if you want one.": "الجهاز اللي اخترته قبل ما عاد موجود، وهذا يصير بعد تحديث ويندوز أو تعريف الصوت. الصوت طالع من الجهاز الافتراضي، وإذا تبي جهاز ثاني اختره من القائمة.",
  "Stay on system default": "خلّه على الافتراضي",
  "Playing through: {name}": "الصوت طالع من: \u2068{name}\u2069",
  "Test sound": "اختبار الصوت",
  "Playing the tone…": "تشتغل النغمة…",
  "The tone played. If you didn't hear it, turn up the speaker or pick another device from the list.": "اشتغلت النغمة. إذا ما سمعتها، ارفع صوت السماعة أو اختر جهاز ثاني من القائمة.",
  "Harbor is muted in the Windows volume mixer, so nothing can be heard.": "هاربور مكتوم في خالط الصوت حق ويندوز، عشان كذا ما تسمع شي.",
  "Unmute and test again": "إلغاء الكتم وإعادة الاختبار",
  "This device didn't open. Check that it's connected and no other program holds it, or pick another device.": "هذا الجهاز ما اشتغل. تأكد إنه موصول وما فيه برنامج ثاني حاجزه، أو اختر جهاز ثاني.",
};

export default audio;
