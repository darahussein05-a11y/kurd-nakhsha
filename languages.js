const locale = $("lang").value || "ckb";
const terms = new Map();
for (const line of `☰ مێنیو|☰ القائمة|☰ Menu
گەڕان|بحث|Search
بگەڕێ|ابحث|Find
ڕێگا|المسار|Route
ڕێی من|طريقي|Rey Min
ڕێگام ون کردووە|أعد التوجيه|Reroute
گەشت|الرحلة|Trip
دەوروبەر|بالقرب|Nearby
ڕاپۆرت|البلاغات|Reports
دەنگ|الصوت|Voice
ئۆفلاین|دون اتصال|Offline
ڕێکخستن|الإعدادات|Settings
شوێنەکانی من|أماكني|My places
◎ شوێنی من|◎ موقعي|◎ My location
دەستپێک|البداية|Start
دەستپێکردن|انطلق|Go
وەستان|إيقاف|Stop
+ وەستان|+ محطة|+ Stop
⇅ پێچەوانە|⇅ عكس|⇅ Reverse
وردەکاری|تفاصيل|Details
هەنگاوەکانی ڕێگا|الاتجاهات|Directions
ئۆتۆمبێل|سيارة|Car
پیادە|مشي|Walk
پاسکیل|دراجة|Bike
بارهەڵگر|شاحنة|Truck
پێشنیارکراو|مقترح|Suggested
خێراترین|الأسرع|Fastest
کورتترین|الأقصر|Shortest
ڕێگا بدۆزەوە|اعرض الطريق|Find route
دەستپێکردنی گەشت|ابدأ الرحلة|Start trip
وەستاندنی گەشت|إنهاء الرحلة|Stop trip
مەبەست لەسەر نەخشە دیاری بکە یان بگەڕێ.|اختر وجهة أو ابحث عنها.|Tap a destination or search.
سەرەتا مەبەست دیاری بکە.|اختر الوجهة أولا.|Choose a destination first.
ڕێگا ئامادەیە.|المسار جاهز.|Route ready.
ڕێگا دەدۆزمەوە…|جارٍ البحث…|Finding a route…
شوێنی خۆت یان خاڵی دەستپێک دیاری بکە.|اختر موقعك أو نقطة البداية.|Use GPS or select a start point.
ئێستا ڕێگا بدۆزەوە.|اعرض الطريق الآن.|Find a route now.
گەڕانەوە|تراجع|Undo
تەواو|تم|Done
ئاسمانی|قمر صناعي|Satellite
شەقام|شوارع|Street
ماڵ|المنزل|Home
کار|العمل|Work
شوێنی پارک|الموقف|Parking
☆ پاشەکەوت|☆ حفظ|☆ Save
هاوبەشکردن|مشاركة|Share
هەڵبژاردنی ڕێگا|خيارات المسار|Route options
کەمکردنەوەی ڕێگای بە پارە|تجنب الرسوم|Avoid tolls
کەمکردنەوەی ڕێگای خێرا|تجنب الطرق السريعة|Avoid highways
کەمکردنەوەی کەشتی|تجنب العبارات|Avoid ferries
قەبارەی بارهەڵگر|أبعاد الشاحنة|Truck dimensions
بەرزی (م)|الارتفاع (م)|Height (m)
پانی (م)|العرض (م)|Width (m)
کێش (تەن)|الوزن (طن)|Weight (t)
دۆزینەوەی ڕێگا|العثور على مسار|Find route
ئامرازەکان|الأدوات|Tools
پێوانەی دووری|قياس المسافة|Measure distance
داگرتنی GPX|تنزيل GPX|Download GPX
نزیکترین شوێنەکان|الأماكن القريبة|Nearby places
بەنزینخانە|وقود|Fuel
دەرمانخانە|صيدلية|Pharmacy
نەخۆشخانە|مستشفى|Hospital
چێشتخانە|مطعم|Restaurant
پارکینگ|موقف|Parking
بانک|مصرف|Bank
کافێ|مقهى|Cafe
بانکۆمات|صراف آلي|ATM
دۆخی ڕێگا|حالة الطريق|Road conditions
+ ڕاپۆرتی نوێ|+ بلاغ جديد|+ New report
نوێکردنەوە|تحديث|Refresh
ڕاپۆرتە گشتییەکان لەسەر نەخشە|البلاغات العامة|Show public reports
خێرایی و ئاگادارکردنەوە|السرعة والتنبيهات|Speed and alerts
سنووری خێرایی بە کم/کاتژمێر|حد السرعة كم/س|Speed limit km/h
پشکنینی کامێرا، بەرزایی و خێرایی|فحص الكاميرات والمطبات والسرعة|Scan cameras, bumps and speed limits
ڕێنمایی دەنگی|الملاحة الصوتية|Voice navigation
دەنگی ڕێنمایی|تشغيل الصوت|Enable voice
خێرایی خوێندنەوە|سرعة الكلام|Speech rate
تاقیکردنەوەی دەنگ|اختبار الصوت|Test voice
دەنگی کوردی بە تۆماری خۆت|سجل صوتك بالكردية|Record Kurdish directions
تۆمارکردن|تسجيل|Record
گوێگرتن|استمع|Listen
سڕینەوە|حذف|Delete
نەخشەی ناوچە|خريطة المنطقة|Local area
داگرتنی ئەم ناوچەیە|تنزيل المنطقة|Download area
بەکارهێنانی نەخشەی داگیراو|استخدم الخريطة المحفوظة|Use downloaded area
ڕێگای پاشەکەوتکراو|المسار المحفوظ|Saved route
هەڵگرتن|حفظ|Save
کردنەوە|فتح|Open
شاشە و گەشت|العرض والرحلة|Display and trip
نووسینی گەورە و لەرین|نص كبير واهتزاز|Large text and vibration
ڕەنگی شەو|الوضع الليلي|Night mode
بەدواداچوونی شوێنم|تتبع موقعي|Follow my location
دامەزراندنی ئەپ|تثبيت التطبيق|Install app
شاشەی تەواو|ملء الشاشة|Fullscreen
سەرچاوە و تایبەتمەندی|المصادر والخصوصية|Sources and privacy
ڕاپۆرتی خۆم|بلاغاتي|My reports
داخستن|إغلاق|Close
ڕێگای داخراو|طريق مغلق|Closure
قەرەباڵغی|ازدحام|Congestion
ڕووداو|حادث|Crash
بەرزایی|مطب|Bump
کامێرا|كاميرا|Camera
بازگە|نقطة تفتيش|Checkpoint
چاڵ|حفرة|Pothole
مەترسی|خطر|Hazard
چاوەڕوانی بە خولەک|التأخير بالدقائق|Delay in minutes
دیاریکردنی شوێن|تحديد الموقع|Place pin
هاوبەشکردنی زیندوو|الموقع المباشر|Live location
هەر کەسێک لینکەکەی هەبێت شوێنت دەبینێت. ئەپەکە کراوە بهێڵەرەوە.|كل من يملك الرابط يرى موقعك. أبق التطبيق مفتوحا.|Anyone with the link can see your location. Keep this app open.
دروستکردنی لینک|إنشاء رابط|Create link
وەستاندنی هاوبەشکردن|إيقاف المشاركة|Stop sharing
عێراق • ئۆفلاین|العراق دون اتصال|Iraq offline
نەخشەی عێراق بکەرەوە|افتح خريطة العراق|Open Iraq map
گەڕانەوە بۆ ئۆنلاین|العودة للإنترنت|Back online
ئۆتۆمبێلی سێ ڕەهەندی|سيارة ثلاثية الأبعاد|3D car
سووڕانەوە لە 3D|التدوير التلقائي|Rotate in 3D
زوومی خۆکار|التقريب التلقائي|Auto zoom
شەوی خۆکار 18–06|ليل تلقائي 18–06|Auto night 18–06
ڕێنمایی بۆ نابینایان|إرشاد صوتي واهتزاز|Accessible walking
هەڵگرتنی شوێنی پارک|حفظ موقف السيارة|Remember parking
شوێنە دووبارەکان|الأماكن المتكررة|Frequent places
خەرجی بەنزین|تكلفة الوقود|Fuel cost
بۆ ڕاست|انعطف يمينا|Turn right
بۆ چەپ|انعطف يسارا|Turn left
ڕاستەوخۆ|استمر للأمام|Continue straight
بگەڕێوە|استدر|U-turn
بازنە|دوار|Roundabout
ڕێگای نوێ|مسار جديد|New route
گەیشتن|الوصول|Arrival
نزیکی مەبەستیت|اقتربت من وجهتك|Near destination
پێچی توند|منعطف حاد|Sharp bend
خولەک|دقيقة|min
مەتر|متر|m
کم|كم|km`.split("\n")) {
  const [from, ar, en] = line.split("|");
  terms.set(from, locale === "en" ? en : ar);
}
function translate(s) {
  if (locale === "ckb" || !s) return s;
  const normal = s.trim().replace(/\s+/g, " ");
  if (terms.has(normal)) return terms.get(normal);
  return s.replace(
    /بۆ ڕاست|بۆ چەپ|ڕاستەوخۆ|بگەڕێوە|خولەک|مەتر|گەیشتن|بازنە|کم/g,
    (k) => terms.get(k) || k,
  );
}
if (locale !== "ckb") {
  document.documentElement.lang = locale;
  $("q").placeholder = locale === "en" ? "Search places" : "ابحث عن مكان";
  for (const el of document.querySelectorAll("option")) el.value = el.value;
  const walk = (node) => {
    if (node.nodeType === 3) {
      const t = translate(node.nodeValue);
      if (t !== node.nodeValue) node.nodeValue = t;
      return;
    }
    if (
      node.nodeType !== 1 ||
      node.matches(
        "script,style,#map,#gl,#phrase,#speaker,#lang,#places,#results,#visits",
      )
    )
      return;
    for (const child of node.childNodes) walk(child);
  };
  walk(document.body);
  new MutationObserver((list) => {
    for (const change of list)
      for (const n of change.addedNodes)
        if (
          n.parentElement &&
          !n.parentElement.closest(
            "#gl,#map,#places,#results,#visits,#phrase,#lang,#speaker",
          )
        )
          walk(n);
  }).observe(document.body, { childList: true, subtree: true });
}
