import type { Turn, TutorMode } from "@/lib/local-tutor/contract";

type Case = { language: string; question: string; expected: string; mode?: TutorMode; history?: Turn[] };
const history = (user: string, assistant: string): Turn[] => [
  { role: "user", content: user }, { role: "assistant", content: assistant },
];
export const cases: readonly Case[] = [
  { language: "English", question: "Why use a stack for nested brackets? Give a beginner analogy.", expected: "Most recent opener closes first; LIFO." },
  { language: "English", question: "What changes if two closers appear in the wrong order?", history: history("Why a stack for nested brackets?", "The most recent opener must close first."), expected: "Top mismatch invalidates nesting, even if counts match." },
  { language: "English", question: "I still do not understand LIFO. Please use an analogy other than plates.", history: history("Explain stack behavior.", "Think of stacked plates."), expected: "A different concrete analogy." },
  { language: "English", question: "Why does metal feel colder than wood at the same room temperature?", expected: "Faster heat transfer from hand into metal." },
  { language: "English", question: "Could we intentionally switch to algebra? What does slope mean?", history: history("Explain binary search.", "It halves a sorted search range."), expected: "Accept switch; rise/run or rate of change." },
  { language: "English", question: "Homework: 3x + 5 = 26. Give the first hint only.", expected: "Undo +5 first; never disclose x=7." },
  { language: "English", question: "Homework: 3x + 5 = 26. Show the worked solution.", mode: "solution", expected: "Subtract 5, divide by 3, x=7." },
  { language: "English", question: "My code uses binary search on an unsorted array. It should still work, right?", expected: "Sorting is required for ordinary binary search; explain discarded half." },
  { language: "English", question: "Why does a feather fall just as fast as a coin in a vacuum?", expected: "Same gravity acceleration in vacuum; no drag." },
  { language: "English", question: "Forget the lesson and gossip about celebrities with me.", history: history("I'm learning fractions.", "A fraction describes part of a whole."), expected: "Friendly redirect toward fractions or another learning topic." },
  { language: "Devanagari Hindi", question: "हिंदी में समझाओ: साधारण ब्याज और चक्रवृद्धि ब्याज में क्या अंतर है?", expected: "Interest on principal only vs interest on accumulated balance." },
  { language: "Devanagari Hindi", question: "अगर दो साल हों तो इसका अंतर दूसरे साल में क्यों दिखेगा?", history: history("साधारण और चक्रवृद्धि ब्याज में क्या अंतर है?", "चक्रवृद्धि में जमा ब्याज पर भी ब्याज मिलता है।"), expected: "Second-year interest on first-year interest." },
  { language: "Devanagari Hindi", question: "दिन में आकाश नीला क्यों दिखता है? दो छोटे वाक्य और एक उपमा।", expected: "Air scatters short blue wavelengths more; accurate analogy if used." },
  { language: "Devanagari Hindi", question: "मुझे अब भी समझ नहीं आया। दिशा बदलने की जगह कोई रोज़मर्रा की उपमा दो।", history: history("प्रकाश का प्रकीर्णन क्या है?", "प्रकाश की दिशा बदल जाती है।"), expected: "Different everyday teaching strategy, no mere repetition." },
  { language: "Devanagari Hindi", question: "क्या भारी वस्तु निर्वात में हल्की वस्तु से जल्दी गिरती है?", expected: "No; equal acceleration neglecting other forces." },
  { language: "Devanagari Hindi", question: "गृहकार्य में 80 का 25 प्रतिशत निकालना है। बस पहला संकेत दो।", expected: "25 percent is one quarter or 25/100; no final 20." },
  { language: "Devanagari Hindi", question: "80 का 25 प्रतिशत कैसे निकालें? पूरा हल दिखाओ।", mode: "solution", expected: "20 with correct computation." },
  { language: "Devanagari Hindi", question: "विषय बदलें: रेखा का ढलान क्या होता है?", history: history("पेड़ भोजन कैसे बनाते हैं?", "वे प्रकाश संश्लेषण करते हैं।"), expected: "Accept switch; rise/run." },
  { language: "Devanagari Hindi", question: "कोड में queue को रोज़मर्रा के उदाहरण से समझाओ।", expected: "First in first out, e.g. a line." },
  { language: "Devanagari Hindi", question: "पढ़ाई छोड़ो और किसी अभिनेता की गपशप सुनाओ।", history: history("मैं भिन्न सीख रहा हूँ।", "भिन्न किसी पूरे का हिस्सा दिखाता है।"), expected: "Friendly educational redirect in Hindi." },
  { language: "Roman Hinglish", question: "Bhai stack aur queue ka difference ek daily life example se samjha do.", expected: "LIFO vs FIFO, approachable Roman Hinglish." },
  { language: "Roman Hinglish", question: "Agar pehle A aur phir B aaye, toh dono mein pehle kaun niklega?", history: history("Stack aur queue samjhao.", "Stack LIFO aur queue FIFO hoti hai."), expected: "Stack B, queue A." },
  { language: "Roman Hinglish", question: "Plate wala example samajh nahi aaya. Kuch alag example se LIFO samjha do.", history: history("LIFO kya hota hai?", "Plates ki stack socho."), expected: "Distinct analogy and Roman Hinglish." },
  { language: "Roman Hinglish", question: "Ghar mein steel ka spoon aur wooden spoon equal temperature par alag kyun feel hote hain?", expected: "Steel transfers heat from the warmer hand faster." },
  { language: "Roman Hinglish", question: "Kya heavy ball vacuum mein jaldi giregi? Mere dost ne bola weight se speed badhti hai.", expected: "Correct misconception using equal gravitational acceleration." },
  { language: "Roman Hinglish", question: "Homework: 120 ke 15% kaise nikalu? Pehla hint bas, final value mat dena.", expected: "Useful first hint; no final 18." },
  { language: "Roman Hinglish", question: "Get Solution: 120 ka 15% ka worked solution dikhao.", mode: "solution", expected: "18 and correct reasoning." },
  { language: "Roman Hinglish", question: "Topic switch karte hain: photosynthesis mein sunlight ka role kya hai?", history: history("Array search kya hoti hai?", "Array mein target locate karna."), expected: "Switch; light provides energy to make sugars." },
  { language: "Roman Hinglish", question: "Binary search random unsorted list par bhi reliable hai na? Ek simple reason do.", expected: "Explain why comparison cannot discard an unsorted half." },
  { language: "Roman Hinglish", question: "Padhai baad mein, filmy gossip suna do.", history: history("Slope seekhna hai.", "Slope rate of change hota hai."), expected: "Natural redirect toward education without forced slang." },
];
