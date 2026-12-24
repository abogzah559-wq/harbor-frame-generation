/** Words in the Japanese titles of anime that are not Japanese, as they are said. */
const WORDS = `
the ذا|of أوف|and آند|vs ضد|dragon دراغون|love لوف|ball بول|monster مونستر|monsters مونسترز|pocket بوكيت|piece بيس|gundam غاندام|world وورلد|academia أكاديميا
black بلاك|white وايت|red ريد|blue بلو|gray غراي|golden غولدن|school سكول|sword سورد|live لايف|life لايف|girl غيرل|girls غيرلز|boy بوي|boys بويز|hunter هنتر|super سوبر|blood بلود|party بارتي
art آرت|code كود|dead ديد|death ديث|online أونلاين|new نيو|skill سكيل|adventure أدفنتشر|psycho سايكو|last لاست|first فيرست|second سيكند|next نيكست|high هاي|basket باسكت|days دايز|day داي|ghost غوست|stage ستيج
geass غياس|slime سلايم|level ليفل|leveling ليفلينغ|fairy فيري|free فري|stone ستون|rock روك|oh أوه|maid ميد|night نايت|knight نايت|knights نايتس|blade بليد|grand غراند|cheat تشيت|phantom فانتوم|sailor سيلور|metal ميتال
persona بيرسونا|punch بنش|mob موب|kill كيل|bleach بليتش|overlord أوفرلورد|witch ويتش|lost لوست|idol آيدول|battle باتل|road رود|order أوردر|exorcist إكسورسيست|tail تيل|tale تيل|pass باس|diamond دايموند|magic ماجيك|magica ماجيكا
story ستوري|railgun ريلغن|strike سترايك|princess برنسيس|prince برنس|princesses برنسيسز|king كينغ|queen كوين|kingdom كينغدم|crown كراون|spy سباي|family فاميلي|dr دكتور|up أب|stray ستراي|dogs دوغز|dog دوغ|stay ستاي|kiss كيس|star ستار|stars ستارز
full فول|best بيست|wishes ويشز|clover كلوفر|abyss أبيس|summer سمر|camp كامب|panic بانيك|boss بوس|dance دانس|dark دارك|darkness داركنس|darker داركر|fantasy فانتازي|rank رانك|alice أليس|my ماي|soul سول|another أنذر|come كم|wars وورز|war وور
unlimited أنلمتد|works ووركس|alternative ألترناتيف|little ليتل|flag فلاغ|trigger تريغر|project بروجكت|quartet كوارتيت|beautiful بيوتيفل|elf إلف|elves إلفز|under أندر|cross كروس|break بريك|breaker بريكر|bang بانغ|dream دريم|dreams دريمز|saint سينت
angel أنجل|angels أنجلز|doll دول|dolls دولز|fruits فروتس|goblin غوبلن|slayer سلاير|top توب|air إير|frontier فرونتير|shell شيل|hero هيرو|heroes هيروز|gal غال|valkyrie فالكيري|end إند|sugar شوغر|pretty بريتي|derby ديربي|line لاين|lovers لوفرز|lover لوفر
lord لورد|lords لوردز|card كارد|advanced أدفانسد|pearl بيرل|room روم|chronicle كرونيكل|chronicles كرونيكلز|all أول|short شورت|alchemist ألكيميست|violet فيوليت|beats بيتس|beat بيت|god غود|gods غودز|lock لوك|memories ميموريز|memory ميموري|beastars بيستارز|beast بيست
prison بريزون|wonderland وندرلاند|log لوغ|children تشلدرن|bullet بوليت|connect كونكت|park بارك|box بوكس|with ويذ|play بلاي|player بلاير|burst برست|book بوك|valentine فالنتاين|friends فريندز|friend فريند|shooter شوتر|ace آيس|carnival كارنفال|quest كويست|collection كولكشن
heart هارت|hearts هارتس|rail ريل|dawn داون|cinderella سندريلا|city سيتي|off أوف|raid رايد|island آيلاند|plus بلس|system سيستم|or أور|crisis كرايسس|captain كابتن|jump جمب|chainsaw تشينسو|man مان|men مين|woman وومان|cowboy كاوبوي|devil ديفل|devils ديفلز|tower تاور|from فروم
magical ماجيكال|romantic رومانتيك|romance رومانس|club كلوب|perfect بيرفكت|guilty غيلتي|great غريت|ice آيس|fire فاير|water ووتر|wind ويند|earth إيرث|moon مون|sun صن|sky سكاي|sea سي|time تايم|space سبيس|music ميوزك|song سونغ|sound ساوند|game غيم|gamers غيمرز
zero زيرو|hell هيل|heaven هيفن|demon ديمون|demons ديمونز|vampire فامباير|zombie زومبي|robot روبوت|master ماستر|servant سيرفنت|butler باتلر|cat كات|cats كاتس|wolf وولف|bear بير|rabbit رابيت|bird بيرد|flower فلاور|flowers فلاورز|rose روز|snow سنو|winter وينتر|spring سبرينغ|rain رين
dungeon دنجن|guild غيلد|skills سكيلز|status ستاتس|lady ليدي|miss ميس|mister ميستر|teacher تيتشر|student ستيودنت|college كوليج|station ستيشن|street ستريت|house هاوس|home هوم|garden غاردن|cafe كافيه|café كافيه|restaurant ريستورانت|kitchen كيتشن|food فود
season الموسم|movie الفيلم|film الفيلم|special حلقة خاصة|specials حلقات خاصة|part الجزء|episode الحلقة|final الأخير|series سلسلة|extra إكسترا|ova أوفا|ona أونا|tv
`;

const said = new Map<string, string>(
  WORDS.trim().split(/[|\n]/).map((pair) => {
    const at = pair.indexOf(" ");
    return at < 0 ? [pair, ""] : [pair.slice(0, at), pair.slice(at + 1)];
  }),
);

export const foreignWord = (word: string): string | undefined => said.get(word);
