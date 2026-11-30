import { createContext, useContext } from 'react';
import { DOCS_DICT } from './i18n-docs.js';
import { AGRI_DICT } from './i18n-agri.js';
import { HEALTH_DICT } from './i18n-health.js';
import { RECORDS_DICT } from './i18n-records.js';

// App-wide language. Navigation, the assistant and the selling workflow are fully translated.
// Screens not yet translated say so (see `screen.notTranslated`).
export const UI_LANGS = [
  { code: 'mr', label: 'मराठी' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'en', label: 'English' },
];

export function defaultLang() {
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'en';
  if (nav.startsWith('mr')) return 'mr';
  if (nav.startsWith('hi')) return 'hi';
  return 'en';
}

export const LangContext = createContext({ lang: 'en', setLang: () => {} });
export const useLang = () => useContext(LangContext);

export function useT() {
  const { lang } = useLang();
  return (key, vars) => translate(lang, key, vars);
}

export function translate(lang, key, vars) {
  const entry = DICT[key];
  let s = entry ? entry[lang] ?? entry.en : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

const DICT = {
  // ---------- Shell ----------
  'app.name': { en: 'Rural AI Companion', mr: 'ग्रामीण AI साथी', hi: 'ग्रामीण AI साथी' },
  'shell.language': { en: 'Language', mr: 'भाषा', hi: 'भाषा' },
  'shell.theme': { en: 'Theme', mr: 'थीम', hi: 'थीम' },
  'shell.auto': { en: 'Auto', mr: 'आपोआप', hi: 'ऑटो' },
  'shell.light': { en: 'Light', mr: 'फिकट', hi: 'लाइट' },
  'shell.dark': { en: 'Dark', mr: 'गडद', hi: 'डार्क' },
  'shell.collapse': { en: 'Collapse sidebar', mr: 'बाजूपट्टी लहान करा', hi: 'साइडबार छोटा करें' },
  'shell.expand': { en: 'Expand sidebar', mr: 'बाजूपट्टी मोठी करा', hi: 'साइडबार बड़ा करें' },
  'shell.skip': { en: 'Skip to content', mr: 'मुख्य मजकुराकडे जा', hi: 'मुख्य सामग्री पर जाएं' },
  'shell.call112': { en: 'Call 112', mr: '112 ला कॉल करा', hi: '112 पर कॉल करें' },
  'shell.demoInfo': { en: 'About this demo and sample modules', mr: 'या डेमोबद्दल आणि नमुना विभाग', hi: 'इस डेमो और नमूना मॉड्यूल के बारे में' },
  'shell.storageFailed': {
    en: 'Could not save on this device. Your latest change may be lost if you close the page. Download a backup from Saved items.',
    mr: 'या डिव्हाइसवर जतन झाले नाही. पेज बंद केल्यास शेवटचा बदल जाऊ शकतो. "जतन केलेले" मधून बॅकअप डाउनलोड करा.',
    hi: 'इस डिवाइस पर सहेजा नहीं गया. पेज बंद करने पर आखिरी बदलाव खो सकता है. "सहेजा गया" से बैकअप डाउनलोड करें.',
  },
  'screen.notTranslated': { en: '', mr: 'हे पान सध्या इंग्रजीत आहे.', hi: 'यह पेज अभी अंग्रेज़ी में है.' },
  'screen.demo': { en: 'Demo module: sample data', mr: 'डेमो विभाग: नमुना माहिती', hi: 'डेमो मॉड्यूल: नमूना डेटा' },

  // ---------- Tasks ----------
  'task.ask': { en: 'Ask', mr: 'विचारा', hi: 'पूछें' },
  'task.sell': { en: 'Sell my crop', mr: 'माझे पीक विका', hi: 'अपनी फसल बेचें' },
  'task.support': { en: 'Find support', mr: 'मदत मिळवा', hi: 'मदद पाएं' },
  'task.documents': { en: 'Check my documents', mr: 'माझी कागदपत्रे तपासा', hi: 'मेरे दस्तावेज़ जांचें' },
  'task.records': { en: 'My records', mr: 'माझ्या नोंदी', hi: 'मेरे रिकॉर्ड' },
  'task.demo': { en: 'Demo modules (sample data)', mr: 'डेमो विभाग (नमुना माहिती)', hi: 'डेमो मॉड्यूल (नमूना डेटा)' },
  'tab.ask': { en: 'Ask', mr: 'विचारा', hi: 'पूछें' },
  'tab.sell': { en: 'Sell', mr: 'विक्री', hi: 'बिक्री' },
  'tab.support': { en: 'Support', mr: 'मदत', hi: 'मदद' },
  'tab.documents': { en: 'Documents', mr: 'कागदपत्रे', hi: 'दस्तावेज़' },
  'tab.records': { en: 'Records', mr: 'नोंदी', hi: 'रिकॉर्ड' },

  // ---------- Tool names and one-line summaries ----------
  'tool.voice': { en: 'Assistant', mr: 'सहाय्यक', hi: 'सहायक' },
  'tool.voice.s': {
    en: 'Ask about farming, health, land, schemes or complaints. Speak or type.',
    mr: 'शेती, आरोग्य, जमीन, योजना किंवा तक्रारींबद्दल विचारा. बोला किंवा टाइप करा.',
    hi: 'खेती, स्वास्थ्य, जमीन, योजना या शिकायत के बारे में पूछें. बोलें या टाइप करें.',
  },
  'tool.sell': { en: 'Best mandi', mr: 'सर्वोत्तम बाजार', hi: 'सबसे अच्छी मंडी' },
  'tool.sell.s': {
    en: 'Where you take home the most money today, after transport and market fee.',
    mr: 'वाहतूक आणि बाजार शुल्क वजा करून आज सर्वात जास्त पैसे कुठे मिळतील ते पहा.',
    hi: 'परिवहन और मंडी शुल्क घटाकर आज सबसे ज़्यादा पैसे कहां मिलेंगे, देखें.',
  },
  'tool.weather': { en: 'Weather', mr: 'हवामान', hi: 'मौसम' },
  'tool.weather.s': { en: 'Now, the next 24 hours and seven days for your village.', mr: 'तुमच्या गावाचे आताचे, पुढील २४ तास आणि सात दिवसांचे हवामान.', hi: 'आपके गांव का अभी का, अगले 24 घंटे और सात दिन का मौसम.' },
  'tool.crop-photo': { en: 'Crop photo', mr: 'पीक फोटो', hi: 'फसल फोटो' },
  'tool.crop-photo.s': { en: 'Upload a crop photo and describe what you see. Get possible causes and field checks.', mr: 'पिकाचा फोटो टाका आणि लक्षणे लिहा. संभाव्य कारणे आणि तपासणी मिळवा.', hi: 'फसल की फोटो डालें और लक्षण लिखें. संभावित कारण और जांच पाएं.' },
  'tool.sos': { en: 'Emergency', mr: 'आपत्कालीन मदत', hi: 'आपातकालीन मदद' },
  'tool.sos.s': { en: 'Call 112 or 108 in one tap, and share your location.', mr: 'एका टॅपमध्ये 112 किंवा 108 ला कॉल करा आणि ठिकाण पाठवा.', hi: 'एक टैप में 112 या 108 पर कॉल करें और अपना स्थान भेजें.' },
  'tool.schemes': { en: 'Schemes', mr: 'योजना', hi: 'योजनाएं' },
  'tool.schemes.s': { en: 'Answer a few questions to see schemes you may qualify for.', mr: 'काही प्रश्नांची उत्तरे द्या आणि तुम्ही पात्र असू शकाल अशा योजना पहा.', hi: 'कुछ सवालों के जवाब दें और जिन योजनाओं के लिए आप पात्र हो सकते हैं, देखें.' },
  'tool.complaints': { en: 'Complaints', mr: 'तक्रारी', hi: 'शिकायतें' },
  'tool.complaints.s': { en: 'Speak or type a complaint. Get a clean letter in your language and English, and where to send it.', mr: 'तक्रार बोला किंवा टाइप करा. तुमच्या भाषेत आणि इंग्रजीत पत्र, आणि ते कुठे पाठवायचे ते मिळवा.', hi: 'शिकायत बोलें या टाइप करें. अपनी भाषा और अंग्रेज़ी में पत्र, और कहां भेजें, पाएं.' },
  'tool.land': { en: 'Land records', mr: 'जमीन नोंदी', hi: 'भूमि रिकॉर्ड' },
  'tool.land.s': { en: 'Check that your 7/12 extract and sale deed describe the same plot, owner and area.', mr: 'सातबारा उतारा आणि खरेदीखतात एकच जमीन, मालक आणि क्षेत्र आहे का ते तपासा.', hi: 'जांचें कि 7/12 उतारा और बिक्री विलेख में एक ही ज़मीन, मालिक और क्षेत्र है.' },
  'tool.tracker': { en: 'Applications', mr: 'अर्ज', hi: 'आवेदन' },
  'tool.tracker.s': { en: 'Application numbers, deadlines and the documents still needed.', mr: 'अर्ज क्रमांक, अंतिम तारखा आणि अजून लागणारी कागदपत्रे.', hi: 'आवेदन नंबर, अंतिम तारीखें और बाकी दस्तावेज़.' },
  'tool.dues': { en: 'Money ledger', mr: 'पैशांचा हिशोब', hi: 'पैसों का हिसाब' },
  'tool.dues.s': { en: 'Money to get, money to give, and loans. Record part payments.', mr: 'घेणे, देणे आणि कर्ज. थोडे-थोडे पैसे नोंदवा.', hi: 'लेना, देना और कर्ज़. किस्तें दर्ज करें.' },
  'tool.saved': { en: 'Saved items', mr: 'जतन केलेले', hi: 'सहेजा गया' },
  'tool.saved.s': { en: 'Land reports, drafts and guides on this device, and a backup of all your records.', mr: 'या डिव्हाइसवरील जमीन अहवाल, मसुदे आणि माहिती, आणि सर्व नोंदींचा बॅकअप.', hi: 'इस डिवाइस पर भूमि रिपोर्ट, ड्राफ्ट और जानकारी, और सभी रिकॉर्ड का बैकअप.' },
  'tool.price-outlook': { en: 'Price outlook', mr: 'भाव अंदाज', hi: 'भाव अनुमान' },
  'tool.price-outlook.s': { en: 'How a price estimate for a few months ahead will work. No estimate until real price history is loaded.', mr: 'काही महिन्यांनंतरचा भाव अंदाज कसा काढला जाईल. खरे जुने भाव मिळेपर्यंत अंदाज नाही.', hi: 'कुछ महीने आगे का भाव अनुमान कैसे निकलेगा. असली पुराने भाव मिलने तक कोई अनुमान नहीं.' },
  'tool.facilities': { en: 'Health facilities', mr: 'आरोग्य केंद्रे', hi: 'स्वास्थ्य केंद्र' },
  'tool.facilities.s': { en: 'PHCs, clinics and hospitals near your village, from OpenStreetMap.', mr: 'तुमच्या गावाजवळील प्राथमिक आरोग्य केंद्रे, दवाखाने आणि रुग्णालये, OpenStreetMap वरून.', hi: 'आपके गांव के पास PHC, क्लिनिक और अस्पताल, OpenStreetMap से.' },
  'tool.health-trends': { en: 'Health trends', mr: 'आरोग्य कल', hi: 'स्वास्थ्य रुझान' },
  'tool.health-trends.s': { en: 'Unusual rises in weekly case reports, by village and disease. Sample counts.', mr: 'गाव आणि आजारानुसार साप्ताहिक रुग्णसंख्येतील असामान्य वाढ. नमुना आकडे.', hi: 'गांव और बीमारी के हिसाब से साप्ताहिक मामलों में असामान्य बढ़त. नमूना आंकड़े.' },
  'tool.twin': { en: 'Village map', mr: 'गाव नकाशा', hi: 'गांव का नक्शा' },
  'tool.twin.s': { en: 'Villages with no hospital or PHC within 15 km, from OpenStreetMap data.', mr: '१५ किमीमध्ये रुग्णालय किंवा PHC नसलेली गावे, OpenStreetMap माहितीवरून.', hi: '15 किमी में अस्पताल या PHC के बिना गांव, OpenStreetMap डेटा से.' },
  'tool.alerts': { en: 'Alerts', mr: 'सूचना', hi: 'सूचनाएं' },
  'tool.alerts.s': { en: 'A sample in-app feed of weather, price and deadline alerts.', mr: 'हवामान, भाव आणि अंतिम तारखेच्या सूचनांचा नमुना.', hi: 'मौसम, भाव और अंतिम तारीख की सूचनाओं का नमूना.' },
  'tool.abha': { en: 'ABHA health ID', mr: 'आभा आरोग्य ओळखपत्र', hi: 'आभा स्वास्थ्य आईडी' },
  'tool.abha.s': { en: 'What ABHA and ABDM are. Not connected yet.', mr: 'आभा आणि ABDM म्हणजे काय. अजून जोडलेले नाही.', hi: 'आभा और ABDM क्या हैं. अभी जुड़ा नहीं है.' },
  'tool.about': { en: 'About this demo', mr: 'या डेमोबद्दल', hi: 'इस डेमो के बारे में' },
  'tool.about.s': { en: 'What works with live data, what uses sample data, and what is planned.', mr: 'काय थेट माहितीवर चालते, काय नमुना माहितीवर, आणि काय नियोजित आहे.', hi: 'क्या लाइव डेटा पर चलता है, क्या नमूना डेटा पर, और क्या योजना में है.' },

  // ---------- Assistant ----------
  'voice.speakBig': { en: 'Speak your question', mr: 'तुमचा प्रश्न बोला', hi: 'अपना सवाल बोलें' },
  'voice.speakAgain': { en: 'Speak', mr: 'बोला', hi: 'बोलें' },
  'voice.tryAsking': { en: 'Try asking', mr: 'असे विचारून पहा', hi: 'ऐसे पूछकर देखें' },
  'voice.explore': { en: 'Open a practical tool', mr: 'उपयुक्त साधन उघडा', hi: 'उपयोगी टूल खोलें' },
  'sell.partial': { en: 'This report contains only part of the available market data. Other markets may have better prices.', mr: 'या अहवालात उपलब्ध बाजार माहितीचा काही भाग आहे. इतर बाजारांत चांगले भाव असू शकतात.', hi: 'इस रिपोर्ट में उपलब्ध बाजार डेटा का कुछ हिस्सा है। दूसरे बाजारों में बेहतर भाव हो सकते हैं।' },
  'voice.ex1': { en: 'Which mandi gives the best onion price today?', mr: 'आज कांद्याला कोणत्या बाजारात सर्वात चांगला भाव आहे?', hi: 'आज प्याज का सबसे अच्छा भाव किस मंडी में है?' },
  'voice.ex2': { en: 'Which schemes can a small farmer apply for?', mr: 'लहान शेतकऱ्यासाठी कोणत्या योजना आहेत?', hi: 'छोटे किसान के लिए कौन सी योजनाएं हैं?' },
  'voice.ex3': { en: 'What should I check on my 7/12 extract?', mr: 'माझ्या सातबारा उताऱ्यावर काय तपासावे?', hi: 'मेरे 7/12 उतारे में क्या जांचना चाहिए?' },
  'voice.question': { en: 'Your question', mr: 'तुमचा प्रश्न', hi: 'आपका सवाल' },
  'voice.orType': { en: 'Or type your question', mr: 'किंवा प्रश्न टाइप करा', hi: 'या सवाल टाइप करें' },
  'voice.send': { en: 'Send', mr: 'पाठवा', hi: 'भेजें' },
  'voice.replyAs': { en: 'Reply as', mr: 'उत्तर', hi: 'जवाब' },
  'voice.text': { en: 'Text', mr: 'लिखित', hi: 'लिखित' },
  'voice.voice': { en: 'Voice', mr: 'आवाज', hi: 'आवाज़' },
  'voice.answering': { en: 'Answering', mr: 'उत्तर तयार होत आहे', hi: 'जवाब तैयार हो रहा है' },
  'voice.stop': { en: 'Stop', mr: 'थांबवा', hi: 'रोकें' },
  'voice.play': { en: 'Play', mr: 'ऐका', hi: 'सुनें' },
  'voice.fromModel': { en: 'Answer from Gemini', mr: 'Gemini कडून उत्तर', hi: 'Gemini से जवाब' },
  'voice.demo': { en: 'Answers unavailable', mr: 'उत्तरे उपलब्ध नाहीत', hi: 'जवाब उपलब्ध नहीं' },
  'voice.open': { en: 'Open {tool}', mr: '{tool} उघडा', hi: '{tool} खोलें' },
  'voice.newChat': { en: 'New conversation', mr: 'नवीन संवाद', hi: 'नई बातचीत' },
  'voice.noServer': {
    en: 'Could not reach the server. Check the connection and send again. Your question is still in the box.',
    mr: 'सर्व्हरशी संपर्क झाला नाही. इंटरनेट तपासा आणि पुन्हा पाठवा. तुमचा प्रश्न बॉक्समध्ये आहे.',
    hi: 'सर्वर से संपर्क नहीं हुआ. इंटरनेट जांचें और फिर भेजें. आपका सवाल बॉक्स में है.',
  },
  'voice.unavailable': {
    en: 'Answers are not available right now. Try again later, or use the tools in the menu.',
    mr: 'सध्या उत्तरे मिळू शकत नाहीत. नंतर पुन्हा प्रयत्न करा, किंवा मेनूमधील साधने वापरा.',
    hi: 'अभी जवाब नहीं मिल सकते. बाद में फिर कोशिश करें, या मेनू के टूल इस्तेमाल करें.',
  },
  'voice.limit': {
    en: 'Too many questions in a minute. Wait a moment and send again. Your question is still in the box.',
    mr: 'एका मिनिटात खूप प्रश्न झाले. थोडे थांबा आणि पुन्हा पाठवा. तुमचा प्रश्न बॉक्समध्ये आहे.',
    hi: 'एक मिनट में बहुत सवाल हो गए. थोड़ा रुकें और फिर भेजें. आपका सवाल बॉक्स में है.',
  },
  'voice.failed': { en: '{msg}. Your question is still in the box.', mr: '{msg}. तुमचा प्रश्न बॉक्समध्ये आहे.', hi: '{msg}. आपका सवाल बॉक्स में है.' },
  'voice.noMic': { en: 'Voice input needs Chrome or Edge. Type your question below.', mr: 'आवाजासाठी Chrome किंवा Edge लागते. खाली प्रश्न टाइप करा.', hi: 'आवाज़ के लिए Chrome या Edge चाहिए. नीचे सवाल टाइप करें.' },
  'voice.geminiVoice': {
    en: 'This device has no {lang} voice, so spoken replies use Gemini’s voice. It takes a few seconds to start.',
    mr: 'या डिव्हाइसवर {lang} आवाज नाही, म्हणून उत्तर Gemini च्या आवाजात ऐकू येईल. सुरू व्हायला काही सेकंद लागतात.',
    hi: 'इस डिवाइस पर {lang} आवाज़ नहीं है, इसलिए जवाब Gemini की आवाज़ में सुनाई देगा. शुरू होने में कुछ सेकंड लगते हैं.',
  },
  'voice.speechFailed': { en: '{msg}. The reply is shown as text.', mr: '{msg}. उत्तर लिखित स्वरूपात दाखवले आहे.', hi: '{msg}. जवाब लिखित रूप में दिखाया गया है.' },
  'dict.listening': { en: 'Listening in {lang}', mr: '{lang} मध्ये ऐकत आहे', hi: '{lang} में सुन रहे हैं' },
  'dict.hearing': { en: 'Hearing you', mr: 'आवाज येत आहे', hi: 'आवाज़ आ रही है' },
  'dict.speakNow': { en: 'Speak now', mr: 'आता बोला', hi: 'अब बोलें' },

  // ---------- Sell my crop ----------
  'sell.crop': { en: 'Crop', mr: 'पीक', hi: 'फसल' },
  'sell.state': { en: 'State', mr: 'राज्य', hi: 'राज्य' },
  'sell.qty': { en: 'Quantity, quintals', mr: 'प्रमाण, क्विंटल', hi: 'मात्रा, क्विंटल' },
  'sell.village': { en: 'Your village', mr: 'तुमचे गाव', hi: 'आपका गांव' },
  'sell.transport': { en: 'Transport cost', mr: 'वाहतूक खर्च', hi: 'परिवहन खर्च' },
  'sell.perKm': { en: '₹ per quintal per km', mr: '₹ प्रति क्विंटल प्रति किमी', hi: '₹ प्रति क्विंटल प्रति किमी' },
  'sell.fee': { en: 'Market fee, %', mr: 'बाजार शुल्क, %', hi: 'मंडी शुल्क, %' },
  'sell.hero': { en: 'Estimated take-home', mr: 'अंदाजे हाती येणारी रक्कम', hi: 'अनुमानित हाथ में आने वाली रकम' },
  'sell.at': { en: 'at {mandi}', mr: '{mandi} येथे', hi: '{mandi} में' },
  'sell.heroSub': {
    en: '{q} quintals × ₹{price} (reported {date}), minus transport ₹{t} and market fee ₹{f}.',
    mr: '{q} क्विंटल × ₹{price} ({date} चा भाव), वाहतूक ₹{t} आणि बाजार शुल्क ₹{f} वजा करून.',
    hi: '{q} क्विंटल × ₹{price} ({date} का भाव), परिवहन ₹{t} और मंडी शुल्क ₹{f} घटाकर.',
  },
  'sell.quoteUsed': { en: 'Transport uses your quote.', mr: 'वाहतुकीसाठी तुम्ही दिलेले भाडे वापरले.', hi: 'परिवहन के लिए आपका भाड़ा लिया गया.' },
  'sell.others': { en: 'Other mandis', mr: 'इतर बाजार', hi: 'अन्य मंडियां' },
  'sell.less': { en: '₹{d} less', mr: '₹{d} कमी', hi: '₹{d} कम' },
  'sell.road': { en: 'about {km} km by road', mr: 'रस्त्याने सुमारे {km} किमी', hi: 'सड़क से लगभग {km} किमी' },
  'sell.price': { en: '₹{p} per quintal', mr: '₹{p} प्रति क्विंटल', hi: '₹{p} प्रति क्विंटल' },
  'sell.quote': { en: 'Trip quote, ₹', mr: 'भाडे, ₹', hi: 'भाड़ा, ₹' },
  'sell.quoteHint': {
    en: 'Have a real quote for the whole trip? Enter it for that mandi and it replaces the estimate.',
    mr: 'पूर्ण फेरीचे खरे भाडे माहीत आहे? त्या बाजारासमोर लिहा, अंदाजाऐवजी तेच वापरले जाईल.',
    hi: 'पूरे सफर का असली भाड़ा पता है? उस मंडी के आगे लिखें, अनुमान की जगह वही लिया जाएगा.',
  },
  'sell.sensKeep': { en: 'If transport costs 50% more, {mandi} is still the best.', mr: 'वाहतूक ५०% महाग झाली तरी {mandi} सर्वोत्तम राहते.', hi: 'परिवहन 50% महंगा होने पर भी {mandi} सबसे अच्छी रहती है.' },
  'sell.sensChange': {
    en: 'If transport costs 50% more, {other} becomes the best. Get a real quote before you go.',
    mr: 'वाहतूक ५०% महाग झाली तर {other} सर्वोत्तम ठरते. जाण्यापूर्वी खरे भाडे विचारा.',
    hi: 'परिवहन 50% महंगा हुआ तो {other} सबसे अच्छी हो जाती है. जाने से पहले असली भाड़ा पूछें.',
  },
  'sell.how': { en: 'How this is worked out', mr: 'हे कसे मोजले', hi: 'यह कैसे निकाला' },
  'sell.howSale': { en: 'Sale', mr: 'विक्री', hi: 'बिक्री' },
  'sell.howFee': { en: 'Market fee', mr: 'बाजार शुल्क', hi: 'मंडी शुल्क' },
  'sell.howTransport': { en: 'Transport', mr: 'वाहतूक', hi: 'परिवहन' },
  'sell.howNet': { en: 'Take-home', mr: 'हाती येणारी रक्कम', hi: 'हाथ में रकम' },
  'sell.howRoad': {
    en: 'Road distance is taken as 1.3 times the straight-line distance, a common rule of thumb. Prices are the modal price reported by each mandi. Mandis whose location is not known are not ranked.',
    mr: 'रस्त्याचे अंतर सरळ अंतराच्या १.३ पट धरले आहे. भाव म्हणजे प्रत्येक बाजाराने नोंदवलेला सर्वसाधारण भाव. ज्या बाजारांचे ठिकाण माहीत नाही ते क्रमात नाहीत.',
    hi: 'सड़क की दूरी सीधी दूरी का 1.3 गुना मानी गई है. भाव हर मंडी का बताया गया मॉडल भाव है. जिन मंडियों का स्थान पता नहीं, वे रैंक में नहीं हैं.',
  },
  'sell.all': { en: 'All {crop} prices in {state} ({n} reports)', mr: '{state} मधील सर्व {crop} भाव ({n} नोंदी)', hi: '{state} में सभी {crop} भाव ({n} रिपोर्ट)' },
  'sell.notRanked': { en: 'location not known, not ranked', mr: 'ठिकाण माहीत नाही, क्रमात नाही', hi: 'स्थान पता नहीं, रैंक में नहीं' },
  'sell.live': { en: 'Live AGMARKNET prices, reported {date}, fetched at {time}.', mr: 'AGMARKNET चे थेट भाव, {date} ची नोंद, {time} ला घेतले.', hi: 'AGMARKNET के लाइव भाव, {date} की रिपोर्ट, {time} पर लिए गए.' },
  'sell.stale': {
    en: 'No {state} reports yet today. Showing the last saved report from {date}. Today’s reports usually arrive during the day.',
    mr: 'आज {state} मधून अजून नोंदी आल्या नाहीत. {date} ची शेवटची जतन केलेली नोंद दाखवत आहे. आजच्या नोंदी दिवसभरात येतात.',
    hi: 'आज {state} से अभी रिपोर्ट नहीं आईं. {date} की आखिरी सहेजी रिपोर्ट दिखा रहे हैं. आज की रिपोर्ट दिन में आती हैं.',
  },
  'sell.cached': {
    en: 'Could not reach the price server. Showing the saved copy reported {date}, fetched at {time}. Prices may have changed.',
    mr: 'भावाच्या सर्व्हरशी संपर्क झाला नाही. {date} ची, {time} ला घेतलेली जतन केलेली प्रत दाखवत आहे. भाव बदलले असू शकतात.',
    hi: 'भाव सर्वर से संपर्क नहीं हुआ. {date} की, {time} पर ली गई सहेजी कॉपी दिखा रहे हैं. भाव बदल गए हो सकते हैं.',
  },
  'sell.offline': { en: 'No connection. Showing the saved copy from {date}. Prices may have changed.', mr: 'इंटरनेट नाही. {date} ची जतन केलेली प्रत दाखवत आहे. भाव बदलले असू शकतात.', hi: 'इंटरनेट नहीं है. {date} की सहेजी कॉपी दिखा रहे हैं. भाव बदल गए हो सकते हैं.' },
  'sell.failed': {
    en: 'Live prices could not be loaded ({msg}). No ranking is shown, because sample prices must not be used for a real sale. Try again in a few minutes.',
    mr: 'थेट भाव मिळाले नाहीत ({msg}). नमुना भाव खऱ्या विक्रीसाठी वापरू नयेत, म्हणून क्रम दाखवला नाही. काही मिनिटांनी पुन्हा प्रयत्न करा.',
    hi: 'लाइव भाव नहीं मिले ({msg}). नमूना भाव असली बिक्री के लिए नहीं, इसलिए रैंकिंग नहीं दिखाई. कुछ मिनट बाद फिर कोशिश करें.',
  },
  'sell.noLive': { en: 'No live {crop} price today at a mandi whose location is known. Try another crop.', mr: 'ठिकाण माहीत असलेल्या कोणत्याही बाजारात आज {crop} चा थेट भाव नाही. दुसरे पीक निवडा.', hi: 'जिन मंडियों का स्थान पता है, वहां आज {crop} का लाइव भाव नहीं. दूसरी फसल चुनें.' },
  'sell.empty': {
    en: 'No {state} reports have arrived today yet, and there is no saved report to show. Reports usually arrive during the day.',
    mr: 'आज {state} मधून अजून नोंदी आल्या नाहीत आणि जतन केलेली नोंदही नाही. नोंदी दिवसभरात येतात.',
    hi: 'आज {state} से अभी रिपोर्ट नहीं आईं और कोई सहेजी रिपोर्ट भी नहीं है. रिपोर्ट दिन में आती हैं.',
  },
  'sell.close': {
    en: 'Close call: {other} pays only ₹{d} less ({pct}%). Prices change from day to day by more than that, so check both before you go.',
    mr: 'जवळपास सारखे: {other} मध्ये फक्त ₹{d} कमी ({pct}%). भाव रोज यापेक्षा जास्त बदलतात, म्हणून जाण्यापूर्वी दोन्ही तपासा.',
    hi: 'लगभग बराबर: {other} में सिर्फ़ ₹{d} कम ({pct}%). भाव रोज़ इससे ज़्यादा बदलते हैं, इसलिए जाने से पहले दोनों जांचें.',
  },
  'sell.deduct': { en: 'Other charges, ₹ per quintal', mr: 'इतर कपात, ₹ प्रति क्विंटल', hi: 'अन्य कटौती, ₹ प्रति क्विंटल' },
  'sell.deductHint': {
    en: 'Hamali, weighing, commission and grading cuts. Ask a trader at the mandi; they differ by mandi.',
    mr: 'हमाली, तोलाई, अडत आणि प्रतवारी कपात. बाजारात व्यापाऱ्याला विचारा; प्रत्येक बाजारात वेगळी असते.',
    hi: 'हमाली, तुलाई, आढ़त और ग्रेडिंग कटौती. मंडी में व्यापारी से पूछें; हर मंडी में अलग होती है.',
  },
  'sell.howDeduct': { en: 'Other charges', mr: 'इतर कपात', hi: 'अन्य कटौती' },
  'sell.enterQty': { en: 'Enter how many quintals you want to sell.', mr: 'किती क्विंटल विकायचे ते लिहा.', hi: 'कितने क्विंटल बेचने हैं, लिखें.' },
  'sell.suspect': { en: 'Left out {n} reports whose price looks like ₹ per kg, not per quintal.', mr: '{n} नोंदी वगळल्या, त्यांचा भाव क्विंटलऐवजी किलोचा वाटतो.', hi: '{n} रिपोर्ट छोड़ी गईं, उनका भाव क्विंटल की जगह किलो का लगता है.' },
  'sell.showAll': { en: 'Show all {n} mandis', mr: 'सर्व {n} बाजार दाखवा', hi: 'सभी {n} मंडियां दिखाएं' },
  'sell.showFewer': { en: 'Show fewer', mr: 'कमी दाखवा', hi: 'कम दिखाएं' },
  'sell.loading': { en: 'Loading prices', mr: 'भाव लोड होत आहेत', hi: 'भाव लोड हो रहे हैं' },
  'sell.range': { en: '₹{min} to ₹{max} that day', mr: 'त्या दिवशी ₹{min} ते ₹{max}', hi: 'उस दिन ₹{min} से ₹{max}' },
};

// Land records, Complaints, Schemes and Applications.
Object.assign(DICT, DOCS_DICT);
Object.assign(DICT, AGRI_DICT, HEALTH_DICT, RECORDS_DICT);
