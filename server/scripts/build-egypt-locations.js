#!/usr/bin/env node
/**
 * Builds the governorate and city lists the address forms and the API both use.
 *
 * Source of truth: open-admin-data's Egypt administrative divisions, the governorate
 * level (27 governorates, official EG codes) and the level below it, the markaz and
 * city divisions. This script downloads those two files, cleans the names for a
 * storefront dropdown, and writes:
 *
 *   server/src/data/egypt-locations.json   the data the API validates against
 *   web/src/data/egypt-locations.js        a copy the storefront imports (Vite cannot
 *                                          read a JSON file outside its own root)
 *
 * The two files are generated together from the same input, so they cannot drift, and
 * server/tests/locations.test.js fails if someone edits one by hand.
 *
 * Cleaning rules: the administrative word (قسم / مركز / مدينة) and an ordinal are
 * dropped, a district and the markaz around it collapse into one city, port police
 * departments and desert strips are left out, and a handful of names are spelled the
 * way Egyptians write them.
 *
 * Usage: node server/scripts/build-egypt-locations.js [--offline]
 *   --offline reuses the copies cached in server/scripts/.cache instead of downloading.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const CACHE = path.join(__dirname, '.cache');
const SOURCES = {
  governorates: 'https://raw.githubusercontent.com/open-admin-data/egypt-administrative-divisions/master/data/all-governorate.json',
  districts: 'https://raw.githubusercontent.com/open-admin-data/egypt-administrative-divisions/master/data/all-district.json',
};

// The 27 governorates, spelled the way the shop writes them. The source has "الاسكندرية"
// and "مدينة الأقصر", which are not what a customer expects to read in a dropdown.
const GOVERNORATES = {
  EG01: { ar: 'القاهرة', en: 'Cairo' },
  EG02: { ar: 'الإسكندرية', en: 'Alexandria' },
  EG03: { ar: 'بورسعيد', en: 'Port Said' },
  EG04: { ar: 'السويس', en: 'Suez' },
  EG11: { ar: 'دمياط', en: 'Damietta' },
  EG12: { ar: 'الدقهلية', en: 'Dakahlia' },
  EG13: { ar: 'الشرقية', en: 'Sharqia' },
  EG14: { ar: 'القليوبية', en: 'Qalyubia' },
  EG15: { ar: 'كفر الشيخ', en: 'Kafr El-Sheikh' },
  EG16: { ar: 'الغربية', en: 'Gharbia' },
  EG17: { ar: 'المنوفية', en: 'Menoufia' },
  EG18: { ar: 'البحيرة', en: 'Beheira' },
  EG19: { ar: 'الإسماعيلية', en: 'Ismailia' },
  EG21: { ar: 'الجيزة', en: 'Giza' },
  EG22: { ar: 'بني سويف', en: 'Beni Suef' },
  EG23: { ar: 'الفيوم', en: 'Fayoum' },
  EG24: { ar: 'المنيا', en: 'Minya' },
  EG25: { ar: 'أسيوط', en: 'Assiut' },
  EG26: { ar: 'سوهاج', en: 'Sohag' },
  EG27: { ar: 'قنا', en: 'Qena' },
  EG28: { ar: 'أسوان', en: 'Aswan' },
  EG29: { ar: 'الأقصر', en: 'Luxor' },
  EG31: { ar: 'البحر الأحمر', en: 'Red Sea' },
  EG32: { ar: 'الوادي الجديد', en: 'New Valley' },
  EG33: { ar: 'مطروح', en: 'Matrouh' },
  EG34: { ar: 'شمال سيناء', en: 'North Sinai' },
  EG35: { ar: 'جنوب سيناء', en: 'South Sinai' },
};

// Divisions that are not a place a courier delivers to: port police departments and the
// desert strips that belong to no village.
const DROP = new Set([
  'اداره شرطه ميناء الأسكندريه',
  'إداره شرطه ميناء دمياط الجديد',
  'إدارة شرطة ميناء بورسعيد',
  'إدارة شرطة ميناء السويس',
  'شرطة طيبة',
  'صحراء أسيوط',
  'صحراء قنا',
  'صحراء سوهاج',
  'خارج الزمام', // "outside the built-up area": a desert strip, not a city
  'الساحل الشمالى', // the same coast appears under Matrouh, where it belongs
]);

// Spelling and spacing the source gets wrong, keyed by the cleaned name it produces.
const AR_FIX = {
  'الزاويةالحمراء': 'الزاوية الحمراء',
  'حدائقالقبة': 'حدائق القبة',
  'روضالفرج': 'روض الفرج',
  'مصرالجديدة': 'مصر الجديدة',
  'مصرالقديمة': 'مصر القديمة',
  'منشأةناصر': 'منشأة ناصر',
  'الواحاتالبحرية': 'الواحات البحرية',
  'ثانمدينةنصر': 'مدينة نصر',
  'نصر': 'مدينة نصر', // Cairo only; the Aswan district of the same name is handled below
  'كفرالدوار': 'كفر الدوار',
  'المحله الكبرى': 'المحلة الكبرى',
  'امبابه': 'إمبابة',
  'مدينه العاشر من رمضان': 'العاشر من رمضان',
  'مدينه دمياط الجديده': 'دمياط الجديدة',
  'مدينه برج العرب الجديده': 'برج العرب الجديدة',
  'الاسماعيلية': 'الإسماعيلية',
  'القنطرة': 'القنطرة غرب',
  'الواحات الخارجة': 'الخارجة',
  'الوحات الداخلة': 'الداخلة',
  'مارينا العلمين السياحية': 'العلمين',
  'أبو طشت': 'أبو تشت',
  'أبوسنبل': 'أبو سنبل',
  'كوم امبو': 'كوم أمبو',
  'أسوان الجديدة': 'أسوان الجديدة',
  'توشكى الجديدة': 'توشكي الجديدة',
  'الساحل الشمالى-جزء': 'الساحل الشمالي',
  'المنصورة': 'المنصورة',
  'عينشمس': 'عين شمس', // the source runs the two words together
  'بنى سويف': 'بني سويف',
  'بنى سويف الجديدة': 'بني سويف الجديدة',
  'بنى عبيد': 'بني عبيد',
  'سيدى جابر': 'سيدي جابر',
  'سيدى سالم': 'سيدي سالم',
  'سيدى برانى': 'سيدي براني',
  'ابوالمطامير': 'أبو المطامير',
  'ابوحمص': 'أبو حمص',
  'إيتاى البارود': 'إيتاي البارود',
  'وادى النطرون': 'وادي النطرون',
  'أبشواى': 'أبشواي',
  'مطاى': 'مطاي',
  'ابو قرقاص': 'أبو قرقاص',
  'نجع حمادى': 'نجع حمادي',
  'الضواحى': 'الضواحي',
  'باب شرقى': 'باب شرق',
  'المنتزة': 'المنتزه',
  'اسيوط الجديدة': 'أسيوط الجديدة',
  'أدفو': 'إدفو',
  'الاسماعيلية': 'الإسماعيلية',
  'الشرقية': 'الشرقية',
};

// Divisions the source leaves out at the markaz level, or that it files only as a village.
// Codes carry an S so they cannot collide with an EG code from the source.
const SUPPLEMENT = {
  EG04: [['العين السخنة', 'Ain Sokhna']],
  EG11: [
    ['السرو', 'El Sarw'],
    ['الروضة', 'El Rawda'],
    ['كفر البطيخ', 'Kafr El-Batikh'],
    ['عزبة البرج', 'Ezbet El Borg'],
    ['ميت أبو غالب', 'Mit Abu Ghalib'],
  ],
  EG13: [
    ['صان الحجر', 'San El Hagar'],
    ['منشأة أبو عمر', 'Manshaat Abu Omar'],
  ],
  EG15: [
    ['بلطيم', 'Baltim'],
    ['برج البرلس', 'Burg El Burullus'],
    ['سيدي غازي', 'Sidi Ghazi'],
  ],
  EG18: [
    ['النوبارية', 'El Nubariya'],
    ['النوبارية الجديدة', 'New Nubariya'],
  ],
  EG19: [
    ['أبو صوير', 'Abu Suweir'],
    ['القصاصين الجديدة', 'New Qassasin'],
  ],
  EG21: [
    ['أبو النمرس', 'Abu El Nomros'],
    ['منشأة القناطر', 'Manshaat El Qanater'],
    ['الهرم', 'Haram'],
  ],
  EG29: [
    ['أرمنت', 'Armant'],
    ['إسنا', 'Esna'],
    ['الطود', 'El Tood'],
    ['البياضية', 'El Bayadiya'],
    ['القرنة', 'El Qarna'],
    ['الأقصر الجديدة', 'New Luxor'],
  ],
  EG32: [
    ['موط', 'Mout'],
    ['بلاط', 'Balat'],
  ],
  EG33: [['النجيلة', 'El Nagila']],
  EG35: [['أبو زنيمة', 'Abu Zenima']],
};

// English names spelled the way the shop writes them, keyed by the final Arabic name.
const EN_FIX = {
  'الجمرك': 'Gomrok', 'الدخيلة': 'Dekheila', 'الرمل': 'El Raml', 'العامرية': 'El Ameria',
  'العطارين': 'El Attarin', 'اللبان': 'El Labban', 'المنتزة': 'El Montazah', 'المنشية': 'El Mansheya',
  'باب شرقى': 'Bab Sharq', 'برج العرب': 'Borg El Arab', 'برج العرب الجديدة': 'New Borg El Arab',
  'سيدى جابر': 'Sidi Gaber', 'كرموز': 'Karmouz', 'محرم بك': 'Moharam Bek', 'مينا البصل': 'Mina El Basal',
  'الإسكندرية': 'Alexandria',
  'أبنوب': 'Abnoub', 'أبوتيج': 'Abu Tig', 'أسيوط': 'Assiut', 'أسيوط الجديدة': 'New Assiut',
  'البدارى': 'Badari', 'الغنايم': 'Ghanaim', 'الفتح': 'El Fath', 'القوصية': 'Qusiya', 'ديروط': 'Dairut',
  'ساحل سليم': 'Sahel Selim', 'صدفا': 'Sidfa', 'منفلوط': 'Manfalut',
  'أبو سنبل': 'Abu Simbel', 'أدفو': 'Edfu', 'أسوان': 'Aswan', 'أسوان الجديدة': 'New Aswan',
  'توشكي الجديدة': 'Toshka', 'دراو': 'Daraw', 'كوم أمبو': 'Kom Ombo', 'نصر': 'Nasr El Nuba',
  'ابوالمطامير': 'Abu El Matamir', 'ابوحمص': 'Abu Homs', 'إدكو': 'Idku', 'الدلنجات': 'Delengat',
  'الرحمانية': 'El Rahmaniya', 'المحمودية': 'El Mahmoudiya', 'إيتاى البارود': 'Itay El Barud',
  'بدر': 'Badr', 'حوش عيسى': 'Housh Eissa', 'دمنهور': 'Damanhour', 'رشيد': 'Rosetta',
  'شبراخيت': 'Shubrakhit', 'غرب النوبارية': 'West Nubariya', 'كفر الدوار': 'Kafr El Dawwar',
  'كوم حمادة': 'Kom Hamada', 'وادى النطرون': 'Wadi El Natrun',
  'الفشن': 'Fashn', 'الواسطى': 'Wasta', 'أهناسيا': 'Ehnasia', 'ببا': 'Biba', 'بني سويف': 'Beni Suef',
  'بني سويف الجديدة': 'New Beni Suef', 'سمسطا': 'Sumusta', 'ناصر': 'Nasser',
  '15 مايو': '15 May', 'الأزبكية': 'Al Azbakeya', 'البساتين': 'El Basatin', 'التبين': 'El Tibbin',
  'الجمالية': 'Gamaleya', 'الخليفة': 'El Khalifa', 'الدرب الأحمر': 'El Darb El Ahmar',
  'الزاوية الحمراء': 'Zawya El Hamra', 'الزمالك': 'Zamalek', 'الزيتون': 'El Zaytoun',
  'الساحل': 'El Sahel', 'السلام': 'El Salam', 'السيدة زينب': 'El Sayeda Zeinab',
  'الشرابية': 'El Sharabiya', 'الشروق': 'Shorouk', 'الظاهر': 'El Daher', 'القاهرة الجديدة': 'New Cairo',
  'المرج': 'El Marg', 'المطرية': 'El Matariya', 'المعادي': 'Maadi', 'الموسكي': 'El Mouski',
  'النزهة': 'Nozha', 'الوايلي': 'El Waili', 'باب الشعرية': 'Bab El Shaaria', 'بولاق': 'Bulaq',
  'حدائق القبة': 'Hadayek El Kobba', 'حلوان': 'Helwan', 'روض الفرج': 'Rod El Farag', 'شبرا': 'Shubra',
  'طره': 'Tora', 'عابدين': 'Abdeen', 'عين شمس': 'Ain Shams', 'قصر النيل': 'Qasr El Nil',
  'مدينة نصر': 'Nasr City', 'مصر الجديدة': 'Heliopolis', 'مصر القديمة': 'Old Cairo',
  'منشأة ناصر': 'Manshiyat Naser',
  'أجا': 'Aga', 'السنبلاوين': 'Sinbillawin', 'المنزلة': 'El Manzala', 'المنصورة': 'Mansoura',
  'بلقاس': 'Bilqas', 'بنى عبيد': 'Beni Ubaid', 'تمى الأمديد': 'Tama El Amdid', 'جمصة': 'Gamasa',
  'دكرنس': 'Dekernes', 'شربين': 'Sherbin', 'طلخا': 'Talkha', 'محلة دمنة': 'Mahallat Damana',
  'منية النصر': 'Minya El Nasr', 'ميت سلسيل': 'Mit Salsil', 'ميت غمر': 'Mit Ghamr', 'نبروة': 'Nabroh',
  'الزرقا': 'El Zarqa', 'دمياط': 'Damietta', 'دمياط الجديدة': 'New Damietta', 'رأس البر': 'Ras El Bar',
  'فارسكور': 'Faraskur', 'كفر سعد': 'Kafr Saad',
  'أبشواى': 'Abshway', 'أطسا': 'Itsa', 'الفيوم': 'Fayoum', 'الفيوم الجديدة': 'New Fayoum',
  'سنورس': 'Sinnuris', 'طامية': 'Tamiya', 'يوسف الصديق': 'Yousef El Seddik',
  'السنطة': 'El Santa', 'المحلة الكبرى': 'El Mahalla El Kubra', 'بسيون': 'Basyoun', 'زفتى': 'Zifta',
  'سمنود': 'Samannoud', 'طنطا': 'Tanta', 'قطور': 'Qutur', 'كفر الزيات': 'Kafr El Zayat',
  '6 أكتوبر': '6th of October', 'أطفيح': 'Atfih', 'الأهرام': 'El Ahram', 'البدرشين': 'Badrashin',
  'الجيزة': 'Giza', 'الحوامدية': 'Hawamdiya', 'الدقي': 'Dokki', 'الشيخ زايد': 'Sheikh Zayed',
  'الصف': 'El Saf', 'العجوزة': 'Agouza', 'العمرانية': 'Omraniya', 'العياط': 'El Ayat',
  'الواحات البحرية': 'Bahariya Oasis', 'الوراق': 'Warraq', 'إمبابة': 'Imbaba', 'أوسيم': 'Ausim',
  'بولاق الدكرور': 'Bulaq El Dakrour', 'كرداسة': 'Kerdasa',
  'الإسماعيلية': 'Ismailia', 'التل الكبير': 'Tal El Kabir', 'القنطرة غرب': 'Qantara West',
  'القنطرة شرق': 'Qantara East', 'فايد': 'Fayed',
  'البرلس': 'Burullus', 'الحامول': 'El Hamoul', 'الرياض': 'Riyadh', 'بيلا': 'Biyala', 'دسوق': 'Desouk',
  'سيدى سالم': 'Sidi Salem', 'فوه': 'Fuwa', 'قلين': 'Qallin', 'كفر الشيخ': 'Kafr El Sheikh',
  'مطوبس': 'Metoubis',
  'الأقصر': 'Luxor',
  'الحمام': 'El Hammam', 'الساحل الشمالي': 'North Coast', 'السلوم': 'Sallum', 'الضبعة': 'El Dabaa',
  'سيدى برانى': 'Sidi Barrani', 'سيوة': 'Siwa', 'العلمين': 'Alamein', 'مرسى مطروح': 'Marsa Matrouh',
  'أشمون': 'Ashmoun', 'الباجور': 'Bagour', 'السادات': 'Sadat City', 'الشهداء': 'El Shohada',
  'بركة السبع': 'Berkat El Sabea', 'تلا': 'Tala', 'سرس الليانة': 'Sers El Layan',
  'شبين الكوم': 'Shebin El Kom', 'قويسنا': 'Quesna', 'منوف': 'Menouf',
  'ابو قرقاص': 'Abu Qurqas', 'العدوة': 'Adwa', 'المنيا': 'Minya', 'المنيا الجديدة': 'New Minya',
  'بنى مزار': 'Beni Mazar', 'دير مواس': 'Deir Mawas', 'سمالوط': 'Samalut', 'مطاى': 'Matay',
  'مغاغة': 'Maghagha', 'ملوى': 'Mallawi',
  'الفرافرة': 'Farafra', 'الخارجة': 'Kharga Oasis', 'الداخلة': 'Dakhla Oasis', 'باريس': 'Paris',
  'الحسنة': 'El Hasana', 'الشيخ زويد': 'Sheikh Zuweid', 'العريش': 'El Arish', 'القسيمة': 'El Qasima',
  'بئر العبد': 'Bir El Abd', 'رفح': 'Rafah', 'رمانة': 'Rummana', 'نخل': 'Nakhl',
  'الجنوب': 'El Ganoub', 'الزهور': 'El Zohour', 'الشرق': 'El Sharq', 'الضواحى': 'El Dawahy',
  'العرب': 'El Arab', 'المناخ': 'El Manakh', 'المناصرة': 'El Manasra', 'بور فؤاد': 'Port Fuad',
  'مبارك - شرق التفريعة': 'Mubarak - Sharq El Tafrea',
  'الخانكة': 'El Khanka', 'الخصوص': 'El Khosous', 'العبور': 'Obour', 'القناطر الخيرية': 'Qanater El Khairiya',
  'بنها': 'Banha', 'شبرا الخيمة': 'Shubra El Kheima', 'شبين القناطر': 'Shebin El Qanater',
  'طوخ': 'Toukh', 'قليوب': 'Qalyub', 'قها': 'Qaha', 'كفر شكر': 'Kafr Shukr',
  'أبو طشت': 'Abu Tisht', 'أرمنت': 'Armant', 'إسنا': 'Esna', 'الوقف': 'El Waqf', 'دشنا': 'Deshna',
  'فرشوط': 'Farshout', 'قفط': 'Qift', 'قنا': 'Qena', 'قنا الجديدة': 'New Qena', 'قوص': 'Qus',
  'نجع حمادى': 'Nag Hammadi', 'نقادة': 'Naqada',
  'الغردقة': 'Hurghada', 'القصير': 'El Quseir', 'حلايب': 'Halayeb', 'رأس غارب': 'Ras Gharib',
  'سفاجا': 'Safaga', 'شلاتين': 'Shalateen', 'مرسى علم': 'Marsa Alam',
  'أبو حماد': 'Abu Hammad', 'أبوكبير': 'Abu Kabir', 'الأبراهيمية': 'Ibrahimiya',
  'الحسينية': 'El Husseiniya', 'الزقازيق': 'Zagazig', 'الصالحية الجديدة': 'El Salhiya',
  'العاشر من رمضان': '10th of Ramadan City', 'القرين': 'El Qurein', 'القنايات': 'Qanayat',
  'أولاد صقر': 'Awlad Saqr', 'بلبيس': 'Bilbeis', 'ديرب نجم': 'Diarb Negm', 'فاقوس': 'Faqous',
  'كفر صقر': 'Kafr Saqr', 'مشتول السوق': 'Mashtoul El Souq', 'منيا القمح': 'Minya El Qamh', 'ههيا': 'Hihya',
  'أخميم': 'Akhmim', 'أخميم الجديدة': 'New Akhmim', 'البلينا': 'Balyana', 'العسيرات': 'El Usayrat',
  'الكوثر': 'El Kawthar', 'المراغة': 'Maragha', 'المنشأة': 'El Monshaa', 'جرجا': 'Girga',
  'جهينة الغربية': 'Guhayna', 'دار السلام': 'Dar El Salam', 'ساقلته': 'Saqulta', 'سوهاج': 'Sohag',
  'سوهاج الجديدة': 'New Sohag', 'طما': 'Tama', 'طهطا': 'Tahta',
  'أبو رديس': 'Abu Redis', 'الطور': 'El Tor', 'دهب': 'Dahab', 'رأس سدر': 'Ras Sedr',
  'سانت كاترين': 'Saint Catherine', 'شرم الشيخ': 'Sharm El Sheikh', 'طابا': 'Taba', 'نويبع': 'Nuweiba',
  'المنتزه': 'El Montazah', 'باب شرق': 'Bab Sharq', 'سيدي جابر': 'Sidi Gaber', 'أبو المطامير': 'Abu El Matamir',
  'أبو حمص': 'Abu Homs', 'وادي النطرون': 'Wadi El Natrun', 'بني عبيد': 'Beni Ubaid', 'أبشواي': 'Abshway',
  'الضواحي': 'El Dawahy', 'أبو قرقاص': 'Abu Qurqas', 'مطاي': 'Matay', 'إدفو': 'Edfu',
  'نصر النوبة': 'Nasr El Nuba', 'سيدي براني': 'Sidi Barrani', 'سيدي سالم': 'Sidi Salem', 'بني سويف': 'Beni Suef',
  'بني سويف الجديدة': 'New Beni Suef', 'المنشأة': 'El Monshaa', 'جهينة الغربية': 'Guhayna',
  'الأربعين': 'El Arbaeen', 'الجناين': 'El Ganayen', 'السويس': 'Suez', 'عتاقة': 'Ataqa', 'فيصل': 'Faisal',
};

// An Aswan district and a Cairo one are both called "نصر" in the source; only the Cairo
// one is a city name people use, so the Aswan one keeps its own spelling.
const GOV_DROP = {
  EG27: new Set(['أرمنت', 'إسنا']),
};

const GOV_SPECIFIC_AR = {
  EG28: { نصر: 'نصر النوبة' },
};

const PREFIX = /^(قسم|مركز|مدينة|حي|شياخة)\s+/;
const ORDINAL = /^(اول|أول|ثان|ثانى|ثاني|ثالث|ثالثة|رابع|رابعة)\s+/;

function cleanAr(raw) {
  let out = String(raw || '')
    .replace(/[\u00a0\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  for (let pass = 0; pass < 2; pass += 1) {
    const before = out;
    out = out.replace(PREFIX, '').replace(ORDINAL, '').trim();
    if (out === before) break;
  }
  return out;
}

function cleanEn(raw) {
  return String(raw || '').trim().replace(/\s+/g, ' ').replace(/\s+\d+$/, '');
}

async function load(name, url, offline) {
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, `${name}.json`);
  if (offline) {
    if (!fs.existsSync(file)) throw new Error(`--offline and no cached copy at ${file}`);
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  const text = await res.text();
  fs.writeFileSync(file, text);
  return JSON.parse(text);
}

async function main() {
  const offline = process.argv.includes('--offline');
  const govs = await load('governorates', SOURCES.governorates, offline);
  const districts = await load('districts', SOURCES.districts, offline);

  const governorates = govs
    .map((gov) => {
      const names = GOVERNORATES[gov.id];
      if (!names) throw new Error(`unknown governorate code in the source: ${gov.id}`);
      const cities = [];
      const seen = new Set();
      for (const district of districts.filter((entry) => entry.parent && entry.parent.id === gov.id)) {
        const specific = (GOV_SPECIFIC_AR[gov.id] || {})[cleanAr(district.name.local)];
        const ar = specific || AR_FIX[cleanAr(district.name.local)] || cleanAr(district.name.local);
        if (!ar || DROP.has(ar) || (GOV_DROP[gov.id] && GOV_DROP[gov.id].has(ar)) || seen.has(ar)) continue;
        seen.add(ar);
        cities.push({ code: district.id, ar, en: EN_FIX[ar] || cleanEn(district.name.en) || ar });
      }
      (SUPPLEMENT[gov.id] || []).forEach(([ar, en], index) => {
        if (seen.has(ar)) return;
        seen.add(ar);
        cities.push({ code: `${gov.id}S${index + 1}`, ar, en });
      });
      if (cities.length === 0) throw new Error(`no cities for ${gov.id}`);
      cities.sort((a, b) => a.ar.localeCompare(b.ar, 'ar'));
      return { code: gov.id, ar: names.ar, en: names.en, cities };
    })
    .sort((a, b) => a.en.localeCompare(b.en, 'en'));

  const data = {
    _source: SOURCES,
    _generated: 'server/scripts/build-egypt-locations.js',
    _note:
      'Egypt’s 27 governorates and the markaz and cities inside each. Codes are the official EG codes from the source; the storefront and the API both validate a city against its governorate with them.',
    governorates,
  };

  const json = `${JSON.stringify(data, null, 2)}\n`;
  const jsonPath = path.join(ROOT, 'server', 'src', 'data', 'egypt-locations.json');
  fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
  fs.writeFileSync(jsonPath, json);

  const webPath = path.join(ROOT, 'web', 'src', 'data', 'egypt-locations.js');
  fs.mkdirSync(path.dirname(webPath), { recursive: true });
  fs.writeFileSync(
    webPath,
    [
      '// Generated from server/src/data/egypt-locations.json by server/scripts/build-egypt-locations.js.',
      '// Do not edit by hand: run `npm run locations` at the repo root after changing the server copy,',
      '// or the address tests will fail on the difference.',
      `export const GOVERNORATES = ${JSON.stringify(governorates, null, 2)};`,
      '',
    ].join('\n')
  );

  const cityCount = governorates.reduce((total, gov) => total + gov.cities.length, 0);
  console.log(`[locations] ${governorates.length} governorates, ${cityCount} cities`);
  console.log(`[locations] wrote ${path.relative(ROOT, jsonPath)} and ${path.relative(ROOT, webPath)}`);
}

main().catch((err) => {
  console.error('[locations] failed:', err.message);
  process.exit(1);
});
