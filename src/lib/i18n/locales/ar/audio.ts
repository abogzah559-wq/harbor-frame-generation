/** Device names are Latin inside Arabic: \u2068…\u2069 keeps each one together, its
 *  brackets included, and out of the direction of the sentence. */
const audio: Record<string, string> = {
  "“{name}” isn't connected, so the sound now comes from the system default.": "«⁨{name}⁩» غير موصول، فحوّلنا الصوت إلى جهاز ويندوز الافتراضي.",
  "The saved audio device no longer exists, so the sound now comes from the system default.": "جهاز الصوت المحفوظ لم يعد موجودًا، فحوّلنا الصوت إلى جهاز ويندوز الافتراضي.",
  "The chosen audio device didn't open, so the sound now comes from the system default.": "جهاز الصوت الذي اخترته لم يعمل، فحوّلنا الصوت إلى جهاز ويندوز الافتراضي.",
  "A sound effect didn't work and was turned off so the sound keeps playing.": "لم يعمل مؤثر الصوت، فأوقفناه ليستمر الصوت.",
  "No sound: no audio device could be opened. Check that your speakers or headphones are connected.": "لا يوجد صوت: تعذّر فتح أي جهاز صوت. تأكد من أن السماعة موصولة.",
  "This audio track can't be played. Try another audio track or source.": "مسار الصوت هذا لا يعمل. جرّب مسار صوت آخر أو مصدرًا آخر.",
  "Harbor is muted in the Windows volume mixer. Settings, then Output device, can unmute it.": "Harbor مكتوم في خالط الصوت في ويندوز. يمكنك إلغاء الكتم من الإعدادات، عند «جهاز الإخراج».",
  "Sound is muted": "الصوت مكتوم",
  "Saved device": "الجهاز المحفوظ",
  "“{name}” isn't connected right now. The sound comes from the system default and goes back to it once it's connected.": "«⁨{name}⁩» غير موصول الآن، فالصوت يصدر من الجهاز الافتراضي، وسيعود إلى جهازك تلقائيًا إذا وصلته.",
  "The device you picked before no longer exists, which happens after a Windows or driver update. The sound comes from the system default; pick another device if you want one.": "الجهاز الذي اخترته سابقًا لم يعد موجودًا، وهذا يحدث بعد تحديث ويندوز أو تعريف الصوت. الصوت يصدر من الجهاز الافتراضي، وإذا أردت جهازًا آخر فاختره من القائمة.",
  "Stay on system default": "إبقاء الافتراضي",
  "Playing through: {name}": "الصوت يصدر من: ⁨{name}⁩",
  "Test sound": "اختبار الصوت",
  "Playing the tone…": "جارٍ تشغيل النغمة…",
  "The tone played. If you didn't hear it, turn up the speaker or pick another device from the list.": "شُغّلت النغمة. إذا لم تسمعها، فارفع صوت السماعة أو اختر جهازًا آخر من القائمة.",
  "Harbor is muted in the Windows volume mixer, so nothing can be heard.": "Harbor مكتوم في خالط الصوت في ويندوز، لذلك لا تسمع شيئًا.",
  "Unmute and test again": "إلغاء الكتم وإعادة الاختبار",
  "This device didn't open. Check that it's connected and no other program holds it, or pick another device.": "لم يعمل هذا الجهاز. تأكد من أنه موصول ولا يحجزه برنامج آخر، أو اختر جهازًا آخر.",
};

export default audio;
