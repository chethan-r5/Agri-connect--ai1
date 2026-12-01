"""Generates shared/i18n.json (English + the 22 Eighth-Schedule languages) and shared/crops.json.
Edit the tables below, run `python tools/gen_data.py`, then copy the JSON into the frontends (see README)."""
import json, os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shared")
KEYS = "features crops contact title sub cta f1 f2 f3 name msg send".split()
# code|language|flags (R = right-to-left, D = draft, needs native review)|12 strings in KEYS order
LANGS = """en|English||Features|Crops|Contact|Sell your crop at the best price|Free for farmers. Live bids. Safe payment.|Start selling|Live bidding|Safe payment|Quality passport|Your name|Message|Send
as|অসমীয়া (Assamese)||বৈশিষ্ট্য|শস্য|যোগাযোগ|আপোনাৰ শস্য উত্তম দামত বিক্ৰী কৰক|কৃষকৰ বাবে বিনামূলীয়া। লাইভ বিড। সুৰক্ষিত পেমেন্ট।|বিক্ৰী আৰম্ভ কৰক|লাইভ বিড|সুৰক্ষিত পেমেন্ট|গুণগত পাছপৰ্ট|আপোনাৰ নাম|বাৰ্তা|পঠাওক
bn|বাংলা (Bengali)||বৈশিষ্ট্য|ফসল|যোগাযোগ|আপনার ফসল সেরা দামে বিক্রি করুন|কৃষকদের জন্য বিনামূল্যে। লাইভ নিলাম। নিরাপদ পেমেন্ট।|বিক্রি শুরু করুন|লাইভ নিলাম|নিরাপদ পেমেন্ট|মান পাসপোর্ট|আপনার নাম|বার্তা|পাঠান
brx|बड़ो (Bodo)|D|बाहागो|बिदै|जोबोद|नोंनि बिदैखौ गोजोन दामाव फिनाङा|गोदान्नि थाखाय फोकसोंनि। लाइभ बिड। सुरक्षित पेमेन्ट।|फिनाङा जागाबो|लाइभ बिड|सुरक्षित पेमेन्ट|गुनथाय पासपोर्ट|नोंनि मुं|खौसे|हेजो
doi|डोगरी (Dogri)|D|खासियतां|फसलां|संपर्क|अपनी फसल सब थमां बड़िया भाऽ उप्पर बेचो|कसानें लेई मुफ्त। लाइव बोली। सुरक्षित भुगतान।|बेचना शुरू करो|लाइव बोली|सुरक्षित भुगतान|क्वालिटी पासपोर्ट|तुंदा नांऽ|संदेश|भेजो
gu|ગુજરાતી (Gujarati)||સુવિધાઓ|પાક|સંપર્ક|તમારો પાક શ્રેષ્ઠ ભાવે વેચો|ખેડૂતો માટે મફત. લાઇવ બોલી. સુરક્ષિત ચુકવણી.|વેચાણ શરૂ કરો|લાઇવ બોલી|સુરક્ષિત ચુકવણી|ગુણવત્તા પાસપોર્ટ|તમારું નામ|સંદેશ|મોકલો
hi|हिन्दी (Hindi)||विशेषताएँ|फसलें|संपर्क|अपनी फसल सबसे अच्छे दाम पर बेचें|किसानों के लिए मुफ़्त। लाइव बोली। सुरक्षित भुगतान।|बेचना शुरू करें|लाइव बोली|सुरक्षित भुगतान|गुणवत्ता पासपोर्ट|आपका नाम|संदेश|भेजें
kn|ಕನ್ನಡ (Kannada)||ವೈಶಿಷ್ಟ್ಯಗಳು|ಬೆಳೆಗಳು|ಸಂಪರ್ಕ|ನಿಮ್ಮ ಬೆಳೆಯನ್ನು ಉತ್ತಮ ಬೆಲೆಗೆ ಮಾರಿ|ರೈತರಿಗೆ ಉಚಿತ. ಲೈವ್ ಬಿಡ್. ಸುರಕ್ಷಿತ ಪಾವತಿ.|ಮಾರಾಟ ಆರಂಭಿಸಿ|ಲೈವ್ ಬಿಡ್ಡಿಂಗ್|ಸುರಕ್ಷಿತ ಪಾವತಿ|ಗುಣಮಟ್ಟದ ಪಾಸ್‌ಪೋರ್ಟ್|ನಿಮ್ಮ ಹೆಸರು|ಸಂದೇಶ|ಕಳುಹಿಸಿ
ks|کٲشُر (Kashmiri)|RD|خصوصیات|فصل|رابطہ|پنُن فصل بہترین قیمتس پیٹھ بیچیو|کسانن خاطرٕ مفت۔ لایو بولی۔ محفوظ ادائیگی۔|بیچن شروع کٔرو|لایو بولی|محفوظ ادائیگی|معیار پاسپورٹ|توہہِ نٲو|پیغام|بھیجو
kok|कोंकणी (Konkani)|D|वैशिष्ट्यां|पिकां|संपर्क|तुमचें पीक चड दरान विकात|शेतकारांक फुकट. थेट बोली. सुरक्षीत पेमेंट.|विक्री सुरू करात|थेट बोली|सुरक्षीत पेमेंट|गुणवत्ता पासपोर्ट|तुमचें नांव|संदेश|धाडात
mai|मैथिली (Maithili)|D|विशेषता|फसल|संपर्क|अपन फसल नीक दाम पर बेचू|किसानक लेल मुफ्त। लाइव बोली। सुरक्षित भुगतान।|बेचब शुरू करू|लाइव बोली|सुरक्षित भुगतान|गुणवत्ता पासपोर्ट|अहाँक नाम|संदेश|पठाउ
ml|മലയാളം (Malayalam)||സവിശേഷതകൾ|വിളകൾ|ബന്ധപ്പെടുക|നിങ്ങളുടെ വിള മികച്ച വിലയ്ക്ക് വിൽക്കൂ|കർഷകർക്ക് സൗജന്യം. തത്സമയ ലേലം. സുരക്ഷിത പേയ്‌മെന്റ്.|വിൽക്കാൻ തുടങ്ങൂ|തത്സമയ ലേലം|സുരക്ഷിത പേയ്‌മെന്റ്|ഗുണനിലവാര പാസ്‌പോർട്ട്|നിങ്ങളുടെ പേര്|സന്ദേശം|അയയ്ക്കുക
mni|ꯃꯦꯇꯦꯏ (Manipuri / Meitei)|D|Features|Crops|Contact|Sell your crop at the best price|Free for farmers. Live bids. Safe payment.|Start selling|Live bidding|Safe payment|Quality passport|Your name|Message|Send
mr|मराठी (Marathi)||वैशिष्ट्ये|पिके|संपर्क|तुमचे पीक सर्वोत्तम भावात विका|शेतकऱ्यांसाठी मोफत. थेट बोली. सुरक्षित पेमेंट.|विक्री सुरू करा|थेट बोली|सुरक्षित पेमेंट|गुणवत्ता पासपोर्ट|तुमचे नाव|संदेश|पाठवा
ne|नेपाली (Nepali)|D|विशेषताहरू|बालीहरू|सम्पर्क|आफ्नो बाली उत्तम मूल्यमा बेच्नुहोस्|किसानका लागि निःशुल्क। प्रत्यक्ष बोली। सुरक्षित भुक्तानी।|बेच्न सुरु गर्नुहोस्|प्रत्यक्ष बोली|सुरक्षित भुक्तानी|गुणस्तर पासपोर्ट|तपाईंको नाम|सन्देश|पठाउनुहोस्
or|ଓଡ଼ିଆ (Odia)||ବୈଶିଷ୍ଟ୍ୟ|ଫସଲ|ଯୋଗାଯୋଗ|ଆପଣଙ୍କ ଫସଲକୁ ସର୍ବୋତ୍ତମ ଦାମରେ ବିକ୍ରି କରନ୍ତୁ|କୃଷକଙ୍କ ପାଇଁ ମାଗଣା। ଲାଇଭ୍ ବିଡ୍। ସୁରକ୍ଷିତ ପେମେଣ୍ଟ।|ବିକ୍ରି ଆରମ୍ଭ କରନ୍ତୁ|ଲାଇଭ୍ ବିଡ୍|ସୁରକ୍ଷିତ ପେମେଣ୍ଟ|ଗୁଣବତ୍ତା ପାସପୋର୍ଟ|ଆପଣଙ୍କ ନାମ|ବାର୍ତ୍ତା|ପଠାନ୍ତୁ
pa|ਪੰਜਾਬੀ (Punjabi)||ਵਿਸ਼ੇਸ਼ਤਾਵਾਂ|ਫਸਲਾਂ|ਸੰਪਰਕ|ਆਪਣੀ ਫਸਲ ਸਭ ਤੋਂ ਵਧੀਆ ਭਾਅ 'ਤੇ ਵੇਚੋ|ਕਿਸਾਨਾਂ ਲਈ ਮੁਫ਼ਤ। ਲਾਈਵ ਬੋਲੀ। ਸੁਰੱਖਿਅਤ ਭੁਗਤਾਨ।|ਵੇਚਣਾ ਸ਼ੁਰੂ ਕਰੋ|ਲਾਈਵ ਬੋਲੀ|ਸੁਰੱਖਿਅਤ ਭੁਗਤਾਨ|ਗੁਣਵੱਤਾ ਪਾਸਪੋਰਟ|ਤੁਹਾਡਾ ਨਾਮ|ਸੁਨੇਹਾ|ਭੇਜੋ
sa|संस्कृतम् (Sanskrit)|D|विशेषताः|सस्यानि|सम्पर्कः|स्वसस्यं सर्वोत्तममूल्येन विक्रीणीत|कृषकेभ्यः निःशुल्कम्। प्रत्यक्षं मूल्याङ्कनम्। सुरक्षितं प्रदानम्।|विक्रयम् आरभत|प्रत्यक्षं मूल्याङ्कनम्|सुरक्षितं प्रदानम्|गुणपत्रम्|भवतः नाम|सन्देशः|प्रेषयतु
sat|ᱥᱟᱱᱛᱟᱲᱤ (Santali)|D|Features|Crops|Contact|Sell your crop at the best price|Free for farmers. Live bids. Safe payment.|Start selling|Live bidding|Safe payment|Quality passport|Your name|Message|Send
sd|سنڌي (Sindhi)|RD|خاصيتون|فصل|رابطو|پنهنجو فصل بهترين قيمت تي وڪڻو|هارين لاءِ مفت. لائيو بولي. محفوظ ادائگي.|وڪرو شروع ڪريو|لائيو بولي|محفوظ ادائگي|معيار پاسپورٽ|توهانجو نالو|پيغام|موڪليو
ta|தமிழ் (Tamil)||அம்சங்கள்|பயிர்கள்|தொடர்பு|உங்கள் பயிரை சிறந்த விலைக்கு விற்கவும்|விவசாயிகளுக்கு இலவசம். நேரடி ஏலம். பாதுகாப்பான கட்டணம்.|விற்கத் தொடங்குங்கள்|நேரடி ஏலம்|பாதுகாப்பான கட்டணம்|தர பாஸ்போர்ட்|உங்கள் பெயர்|செய்தி|அனுப்பு
te|తెలుగు (Telugu)||ఫీచర్లు|పంటలు|సంప్రదించండి|మీ పంటను ఉత్తమ ధరకు అమ్మండి|రైతులకు ఉచితం. లైవ్ బిడ్డింగ్. సురక్షిత చెల్లింపు.|అమ్మడం ప్రారంభించండి|లైవ్ బిడ్డింగ్|సురక్షిత చెల్లింపు|నాణ్యత పాస్‌పోర్ట్|మీ పేరు|సందేశం|పంపండి
ur|اردو (Urdu)|R|خصوصیات|فصلیں|رابطہ|اپنی فصل بہترین قیمت پر بیچیں|کسانوں کے لیے مفت۔ لائیو بولی۔ محفوظ ادائیگی۔|بیچنا شروع کریں|لائیو بولی|محفوظ ادائیگی|معیار پاسپورٹ|آپ کا نام|پیغام|بھیجیں"""
# slug|name|category|season|duration (days)|soil|water need|growing note|SAMPLE modal Rs/kg (demo only, not live data)
CROPS = """rice|Rice (Paddy)|cereal|Kharif|100-150|Clay loam|High|Needs standing water; transplanted or direct-seeded|34
wheat|Wheat|cereal|Rabi|110-130|Loam / clay loam|Medium|Sown in the cool season; cool weather helps grain filling|27
maize|Maize|cereal|Kharif / Rabi|90-120|Well-drained loam|Medium|Avoid waterlogging; responds well to nitrogen|21
ragi|Ragi (Finger millet)|millet|Kharif|90-120|Red loam|Low|Drought-tolerant and nutrient-rich|36
jowar|Jowar (Sorghum)|millet|Kharif / Rabi|100-120|Black or red soils|Low|Grown for both grain and fodder|32
bajra|Bajra (Pearl millet)|millet|Kharif|75-90|Sandy loam|Low|Thrives in dry, hot regions|28
tur|Tur / Arhar (Pigeon pea)|pulse|Kharif|150-180|Well-drained loam|Low|Often intercropped with cereals|95
chickpea|Chickpea (Gram)|pulse|Rabi|95-120|Loam|Low|Avoid excess irrigation|60
greengram|Green gram (Moong)|pulse|Kharif / Zaid|60-70|Loam|Low|Short duration; improves soil nitrogen|85
blackgram|Black gram (Urad)|pulse|Kharif|70-90|Loam / clay loam|Low|Short duration; good rotation crop|80
groundnut|Groundnut|oilseed|Kharif|100-130|Sandy loam|Medium|Loose soil helps pod formation|65
soybean|Soybean|oilseed|Kharif|90-110|Loam|Medium|Good drainage is important|45
sunflower|Sunflower|oilseed|Kharif / Rabi|90-100|Loam|Medium|Needs full sun|60
mustard|Mustard|oilseed|Rabi|110-140|Loam|Low|Prefers cool, dry weather|58
tomato|Tomato|vegetable|Kharif / Rabi|90-120|Loam|Medium|Stake the plants; perishable, so sell fast|18
onion|Onion|vegetable|Rabi / Kharif|100-150|Loam / sandy loam|Medium|Cure bulbs before storage|22
potato|Potato|vegetable|Rabi|90-110|Sandy loam|Medium|Cool nights improve tuber formation|20
chilli|Chilli|vegetable|Kharif / Rabi|150-180|Loam|Medium|Sold green or dried; dry carefully to avoid mould|40
brinjal|Brinjal (Eggplant)|vegetable|Year-round|120-150|Loam|Medium|Watch for shoot and fruit borer|25
okra|Okra (Bhindi)|vegetable|Kharif / Zaid|60-70|Loam|Medium|Harvest every 2-3 days while tender|30
cabbage|Cabbage|vegetable|Rabi|90-120|Loam|Medium|Cool-season crop; handle gently after harvest|14
cotton|Cotton|fibre|Kharif|150-180|Black soil|Medium|Needs warm weather and regular pest scouting|68
sugarcane|Sugarcane|cash crop|Annual|300-365|Deep loam|High|Long duration; a ratoon crop is possible|4
turmeric|Turmeric|spice|Kharif|240-270|Loam|Medium|Rhizome crop; boil and dry after harvest|120
arecanut|Arecanut|plantation|Perennial|-|Loam / laterite|Medium|Palm crop; takes years to start bearing|480
coconut|Coconut|plantation|Perennial|-|Sandy loam|Medium|Harvested every 40-60 days once mature|30
banana|Banana|fruit|Year-round|270-365|Rich loam|High|Needs protection from strong wind|22
mango|Mango|fruit|Summer harvest|Perennial|Deep loam|Low|Flowering needs dry weather|60"""
os.makedirs(OUT, exist_ok=True)
langs = {}
for ln in LANGS.split("\n"):
    f = ln.split("|"); code, label, flags, vals = f[0], f[1], f[2], f[3:]
    assert len(vals) == len(KEYS), (code, len(vals))
    d = {"label": label, "t": dict(zip(KEYS, vals))}
    if "R" in flags: d["rtl"] = True
    if "D" in flags: d["draft"] = True
    langs[code] = d
assert len(langs) == 23            # English + the 22 languages of the Eighth Schedule
cr = []
for ln in CROPS.split("\n"):
    s, n, c, se, dd, so, w, nt, m = ln.split("|")
    cr.append(dict(slug=s, name=n, category=c, season=se, days=dd, soil=so, water=w, note=nt, modal=float(m)))
for fn, obj in (("i18n.json", langs), ("crops.json", cr)):
    with open(os.path.join(OUT, fn), "w", encoding="utf-8") as fh: json.dump(obj, fh, ensure_ascii=False, indent=1)
print(len(langs) - 1, "languages + English,", len(cr), "crops")
