const ACK_RE =
  /^(ok(ay)?|great|good|nice|perfect|awesome|thanks?|thank you|sounds good|alright|all right|sure|cool|got it|i see|mm+|uh-?huh|right|yes|yeah|no|nope|absolutely|excellent|wonderful|fantastic|interesting|makes sense|fair enough|gotcha|love that|awesome,? thank you|oke(y)?|ok|baik(?:lah)?|bagus|keren|mantap|siap|terima kasih|makasih|betul|benar|ya(?: betul)?|tidak|nggak|gak|oh iya|paham|mengerti|saya mengerti|boleh|silakan|tepat|sempurna|luar biasa|menarik|masuk akal|jadi begitu|tentu(?: saja)?|(?:oke|baik|bagus|siap),? terima kasih)[.!,?，。\s]*$/i

const QUESTION_START_RE =
  /\b(tell me|tell us|walk me through|talk me through|describe|explain|how (would|do|did|does|can|could|should|are|is|have)|why (do|did|would|should|are|is|was)|what (is|are|was|were|would|do|did|does|'s|about|makes)|where (do|did|would|are)|when (did|would|was|were|have)|who (is|was|did|are)|which (one|of|is|would|do)|can you|could you|would you|will you|give me an example|give an example|share an example|share a time|have you (ever|worked|led|built|done|had|used|managed|designed)|do you have (experience|any)|let'?s (talk about|start|begin)|suppose|imagine|if you (were|had|have|are)|design (a|an)|implement|write (a|an|the)|what would you|what'?s your|what are your|why are you|why do you|why this|what makes you|is there a time|tell me about|what happened|how did you|any questions for|can you tell)/i

const QUESTION_ID_RE =
  /\b(tolong|ceritakan(?:lah)?|ceritakan tentang|jelaskan|uraikan|gambarkan|bagaimana(?:kah)?|gimana|kenapa|mengapa|apakah|adakah|bisakah|maukah|sebutkan|definisikan|berapa|kapan|siapa|dimana|di mana|ke mana|kemana|apa (?:yang|itu|saja|sih|bedanya|perbedaan|pendapat|alasan|rencana|tujuan|kelebihan|kekurangan|bisa|dapat|lagi|terjadi|akan|menurut|yang dimaksud|arti|definisi|kabar)|menurut (?:kamu|anda|kalian)|menurutmu|pernah (?:kamu|anda)|(?:kamu|anda) pernah|(?:kamu|anda) punya|bisa (?:kamu|anda)|coba (?:jelaskan|ceritakan|sebutkan)|berikan contoh|kasih contoh|desain|rancang|implementasikan|tuliskan|tulis|buatkan|selesaikan|pecahkan|hitung|bandingkan|jika (?:kamu|anda)|kalau (?:kamu|anda)|seandainya|misalkan|bayangkan|bagaimana (?:dengan|kamu|anda|cara)|ada pertanyaan|mau bertanya|ingin bertanya|punya pertanyaan|apa pendapatmu|apa pendapat anda|bagaimana kamu|bagaimana anda|kenapa (?:kamu|anda|memilih|tertarik)|mengapa (?:kamu|anda|memilih|tertarik)|apa yang kamu|apa yang anda|apa yang terjadi|apa yang akan|jelaskan cara|ceritakan pengalaman|kenalkan diri|perkenalkan diri|sebutkan (?:contoh|kelebihan|kekurangan|alasan|tujuan)|alasan (?:anda|kamu)|apa rencana|apa target|apakah (?:kamu|anda)|(?:kamu|anda) (?:mau|ingin) (?:bertanya|tanya)|boleh (?:saya |aku )?tanya)/i

// Latin-script languages other than English/Indonesian. Uses Unicode-aware
// boundaries so accented phrasing (qué, cómo, perché, …) matches correctly.
const QUESTION_INTL_RE = new RegExp(
  '(?<!\\p{L})(?:' +
    [
      // Spanish
      'cuéntame', 'cuéntanos', 'háblame', 'explícame', 'explícanos', 'descríbeme', 'descríbenos',
      'qué (?:es|son|hace|harías|pasa|significa|tal|tipo|diferencia)',
      'cómo (?:funciona|funcionaría|harías|se|maneja|resolver|resolverías|tu|te)',
      'por qué', 'cuál', 'cuáles', 'dónde', 'cuándo', 'quién', 'quiénes',
      'puedes (?:contar|explicar|describir|hablar)',
      'podrías (?:contar|explicar|describir)',
      'has (?:trabajado|construido|liderado|usado|manejado|diseñado)',
      'tienes experiencia', 'diseña', 'implementa', 'escribe',
      // French
      'raconte(?:-moi|-nous)?', 'explique(?:z)?', 'décris', 'décrivez',
      'comment (?:fonctionne|fonctionnerait|ferais|gérer|résoudre|tu|vous)',
      'pourquoi', "qu'est-ce", 'quelle?s? (?:est|sont|serait|est-ce)',
      'peux-tu', 'pouvez-vous', 'pourriez-vous', 'as-tu', 'avez-vous',
      'conçois', 'implémente', 'écris',
      // German
      'erzähl(?:en Sie)?', 'erkläre?n?(?: Sie)?', 'beschreibe?n?(?: Sie)?',
      'wie (?:würdest|würden|funktioniert|hast|haben|wirst|geht|kann man)',
      'warum', 'wieso', 'weshalb', 'was (?:ist|sind|würdest|würden|hast|haben|macht)',
      'welche[rsn]?', 'kannst du', 'können Sie', 'hast du', 'haben Sie',
      'entwirf', 'implementiere', 'schreibe',
      // Portuguese
      'conte(?:-me|-nos)?', 'explique(?:-me)?', 'descreva',
      'como (?:funciona|funcionaria|você|faría|faria|resolver|gerenciar)',
      'por que', 'por quê', 'qual', 'quais', 'o que',
      'você (?:pode|já|tem)', 'pode (?:me )?(?:contar|explicar|descrever)',
      'desenhe', 'implemente', 'escreva',
      // Italian
      'racconta(?:mi|ci)?', 'spiega(?:mi)?', 'descrivi',
      'come (?:funziona|funzionerebbe|faresti|gestire|risolvere|tu)',
      'perché', 'che cosa', 'qual è', 'quale',
      'puoi (?:raccontare|spiegare|descrivere)', 'hai (?:mai|esperienza)',
      'progetta', 'implementa', 'scrivi',
      // Dutch
      'vertel(?: me)?', 'leg uit', 'beschrijf',
      'hoe (?:zou|werkt|heb|ga|kan|zou je)',
      'waarom', 'wat (?:is|zijn|zou|heb|doet)', 'welke',
      'kun je', 'kunt u', 'heb je', 'ontwerp', 'implementeer', 'schrijf',
      // Tagalog
      'paano (?:mo|mo ba|gagawin|gawin)', 'bakit', 'ikwento mo', 'ipaliwanag',
      'ilarawan', 'ano (?:ang|ba|ang mga)', 'sino', 'saan', 'kailan',
      'pwede mo bang', 'may (?:ka bang|experience ka)', 'magdisenyo', 'isulat',
      // Russian
      'расскажи(?:те)?', 'объясни(?:те)?', 'опиши(?:те)?',
      'как (?:бы|работает|ты|вы|можно|сделать|решить)',
      'почему', 'зачем', 'что (?:такое|бы|ты|вы)', 'какой', 'какая', 'какие',
      'можешь', 'можете', 'есть ли', 'спроектируй', 'реализуй', 'напиши',
      // Arabic
      'حدثني', 'أخبرني', 'اشرح', 'لماذا', 'كيف', 'ماذا', 'ما هو', 'ما هي',
      'هل (?:يمكنك|لديك|سبق|عملت|قمت|تعرف)', 'أين', 'متى', 'أي', 'كم',
      // Hindi
      'बताइए', 'बताएं', 'समझाइए', 'समझाएं', 'वर्णन', 'क्या', 'कैसे', 'क्यों',
      'कौन', 'कहाँ', 'कब', 'कितना',
      // Turkish
      'anlatır mısın', 'anlatır mısınız', 'açıklar mısın', 'açıklar mısınız',
      'neden', 'niçin', 'nasıl', 'nedir', 'ne demek', 'hangi', 'nerede',
      'ne zaman', 'kaç', 'anlat', 'açıkla', 'tasarla', 'uygula', 'yazar mısın',
      // Vietnamese
      'tại sao', 'vì sao', 'như thế nào', 'làm thế nào', 'là gì', 'những gì',
      'cái gì', 'kể (?:về|cho)', 'giải thích', 'mô tả', 'hãy', 'có thể',
      'bạn có', 'bạn đã', 'bao giờ', 'khi nào', 'ở đâu', 'thiết kế', 'triển khai'
    ].join('|') +
    ')(?!\\p{L})',
  'iu'
)

// Scripts written without spaces between words (Chinese, Japanese, Korean).
const QUESTION_CJK_RE =
  /(什么|为什么|怎么|怎样|如何|哪些|哪个|哪里|哪儿|谁|何时|多少|能否|可不可以|是不是|有没有|请问|介绍一下|解释一下|谈谈|说说|设计一个|实现一个|写一个|编写|吗[？?]?$|呢[？?]?$|どうして|なぜ|なに|何を|何が|何ですか|教えて|説明して|話して|について|できますか|ましたか|ですか|ますか|どのように|どの|いつ|どこ|だれ|誰|いくつ|いくら|何|무엇|뭐|왜|어떻게|어떤|어디|언제|누구|얼마|인가요|일까요|나요|까요|해 주세요|설명해|말해|이야기해|알려|소개해|설계|구현|작성해)/

/**
 * Heuristic question detector for live interviewer transcripts.
 * Aimed at interview phrasing and short follow-ups in Indonesian, English,
 * and other common languages; avoids triggering on acknowledgements like
 * "great", "okay", or "oke".
 */
export function looksLikeQuestion(text: string): boolean {
  const t = text.trim()
  if (!t) return false
  if (ACK_RE.test(t)) return false
  const words = t.split(/\s+/).filter(Boolean).length
  const hasCjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(t)
  if (t.endsWith('?') || t.endsWith('？')) return words >= 2 || hasCjk
  if (QUESTION_CJK_RE.test(t) && (hasCjk ? t.length >= 4 : words >= 3)) return true
  if (QUESTION_ID_RE.test(t) || QUESTION_START_RE.test(t) || QUESTION_INTL_RE.test(t)) {
    return words >= 3
  }
  return false
}

export function stripTrailingAck(text: string): string {
  return text.trim()
}
