import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { DifficultyMode, MissionType, Passage, QuestionType, VocabularyItem } from '../src/types';

export type AIPromptType =
  | 'EXPLAIN_WORD'
  | 'EXPLAIN_SENTENCE'
  | 'READING_HINT'
  | 'PRACTICE_QUESTION'
  | 'TRANSLATE_QUESTION'
  | 'CHAT';

interface AIAssistParams {
  activityTitle: string;
  level: string;
  passages: Passage[];
  vocabulary: VocabularyItem[];
  promptType: AIPromptType;
  userQuery: string;
  questionContext?: string;
  uiLang?: 'th' | 'en';
}

export interface AIAssistResult {
  reply: string;
  usedFallback: boolean;
}

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

function buildFallbackReply(params: AIAssistParams): string {
  const isThai = params.uiLang !== 'en';
  const queryLower = params.userQuery.toLowerCase();
  const matchedVocab = params.vocabulary.find((v) =>
    queryLower.includes(v.word.toLowerCase())
  );

  if (params.promptType === 'TRANSLATE_QUESTION') {
    const qText = params.questionContext || params.userQuery;
    const matchedInQ = params.vocabulary.filter((v) =>
      qText.toLowerCase().includes(v.word.toLowerCase())
    );
    const vocabHint =
      matchedInQ.length > 0
        ? `\n\nคำศัพท์สำคัญในโจทย์:\n${matchedInQ
            .map((v) => `• ${v.word} = ${v.thaiMeaning}`)
            .join('\n')}`
        : '';
    return isThai
      ? `คำแนะนำโจทย์: โจทย์ข้อนี้ถามว่า "${qText}"\nลองสังเกตคำสำคัญ (Who / What / Where / When / Why) แล้วกลับไปเช็กย่อหน้าที่เกี่ยวข้องในบทอ่าน${vocabHint}`
      : `Question Guide: Focus on the key words in "${qText}" and match them against the reading paragraph.`;
  }

  if (params.promptType === 'EXPLAIN_WORD' && matchedVocab) {
    return isThai
      ? `**${matchedVocab.word}** (${matchedVocab.partOfSpeech}) แปลว่า **${matchedVocab.thaiMeaning}**\nความหมายภาษาอังกฤษ: ${matchedVocab.englishMeaning}\n\nดูตัวอย่างในย่อหน้าที่ ${matchedVocab.paragraphRef}: "${matchedVocab.exampleSentence}"`
      : `**${matchedVocab.word}** (${matchedVocab.partOfSpeech}) means *${matchedVocab.englishMeaning}* (ไทย: ${matchedVocab.thaiMeaning}).\n\nLook at Paragraph ${matchedVocab.paragraphRef}: "${matchedVocab.exampleSentence}"`;
  }

  if (params.promptType === 'PRACTICE_QUESTION') {
    const p1 = params.passages[0];
    return p1
      ? isThai
        ? `คำถามฝึกเพิ่มเติม (จากย่อหน้าที่ ${p1.paragraphNumber}): ลองอ่านย่อหน้าที่ ${p1.paragraphNumber} อีกครั้งแล้วบอกให้ได้ว่าเหตุการณ์หลักเกิดขึ้นที่ไหนและมีใครเกี่ยวข้องบ้าง?`
        : `Extra Practice Question (from Paragraph ${p1.paragraphNumber}): Read Paragraph ${p1.paragraphNumber} again and identify one key detail about the setting.`
      : isThai
      ? 'ลองสรุปเหตุการณ์สำคัญของย่อหน้าแรกด้วยประโยคภาษาอังกฤษสั้น ๆ 1 ประโยค'
      : 'Try summarizing the main event of Paragraph 1 in one English sentence.';
  }

  if (params.promptType === 'READING_HINT') {
    const words = queryLower
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3);
    let bestPara = params.passages[0];
    let bestScore = -1;
    for (const p of params.passages) {
      const pLower = p.englishText.toLowerCase();
      const score = words.reduce((acc, w) => acc + (pLower.includes(w) ? 1 : 0), 0);
      if (score > bestScore) {
        bestScore = score;
        bestPara = p;
      }
    }
    if (bestPara) {
      return isThai
        ? `เบาะแสการอ่าน: ลองกลับไปอ่าน **ย่อหน้าที่ ${bestPara.paragraphNumber}** อย่างช้า ๆ สังเกตคำกริยาและคำนามที่บอกเหตุการณ์สำคัญ โดยไม่ต้องเดาคำตอบล่วงหน้า`
        : `Reading Clue: Re-read Paragraph ${bestPara.paragraphNumber} carefully. Focus on the nouns and actions describing what happened.`;
    }
  }

  if (matchedVocab) {
    return isThai
      ? `**${matchedVocab.word}** แปลว่า ${matchedVocab.thaiMeaning} (${matchedVocab.englishMeaning}) พบได้ในย่อหน้าที่ ${matchedVocab.paragraphRef}`
      : `**${matchedVocab.word}** (${matchedVocab.thaiMeaning}) — ${matchedVocab.englishMeaning}. Found in Paragraph ${matchedVocab.paragraphRef}.`;
  }

  return isThai
    ? `เคล็ดลับการอ่าน: แยกประโยคเป็น ประธาน + กริยา + รายละเอียดสำคัญ แล้วตรวจสอบย่อหน้าที่ 1–${params.passages.length} ในห้องอ่านเรื่อง หรือกดแตะที่คำศัพท์สีอำพันเพื่อดูคำแปลได้ทันที`
    : `Tutor Tip: Break the sentence into subject + verb + key detail, and check Paragraph 1–${params.passages.length} in the Reading Room for direct evidence.`;
}

export async function generateReadingAssistance(
  params: AIAssistParams
): Promise<AIAssistResult> {
  const client = getGeminiClient();
  if (!client) {
    return {
      reply: buildFallbackReply(params),
      usedFallback: true,
    };
  }

  const passageText = [...params.passages]
    .sort((a, b) => a.paragraphNumber - b.paragraphNumber)
    .map((p) => `[Paragraph ${p.paragraphNumber}]\n${p.englishText}`)
    .join('\n\n');

  const vocabText = params.vocabulary
    .map((v) => `- ${v.word} (${v.partOfSpeech}): ${v.englishMeaning} / ${v.thaiMeaning}`)
    .join('\n');

  const isThai = params.uiLang !== 'en';

  const systemInstruction = `You are a supportive English reading tutor helping ${params.level} Thai students investigate "${params.activityTitle}" in an educational reading escape room.

STRICT RULES:
1. NEVER reveal direct quiz answers, answer keys, which option letter is right, secret code digits, or the final password.
2. NEVER invent facts not present in the provided reading passage.
3. Response language: ${
    isThai
      ? 'Explain primarily in warm, simple, encouraging Thai (ภาษาไทยที่เข้าใจง่าย ไม่ใช้ศัพท์วิชาการยาก), keeping English vocabulary/quotes from the story in English.'
      : 'Respond primarily in clear, learner-friendly English with short Thai meanings in parentheses where helpful.'
  }
4. Keep explanations concise (under 140 words) and step-by-step.
5. If mode is TRANSLATE_QUESTION, translate and explain what the English question is asking in clear Thai and suggest what kind of clue to look for in the story—WITHOUT hinting at which choice is correct.`;

  const promptBody = `PASSAGE CONTEXT:
${passageText}

VOCABULARY LIST:
${vocabText}

REQUEST MODE: ${params.promptType}
${params.questionContext ? `CURRENT QUESTION (DO NOT GIVE THE ANSWER): ${params.questionContext}` : ''}
STUDENT REQUEST: ${params.userQuery}`;

  try {
    const response = await client.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: promptBody,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text?.trim();
    if (!text) {
      return { reply: buildFallbackReply(params), usedFallback: true };
    }

    return { reply: text, usedFallback: false };
  } catch (err) {
    console.error('Gemini API assist error:', err);
    return { reply: buildFallbackReply(params), usedFallback: true };
  }
}

export async function translateParagraphsToThai(
  englishParagraphs: string[]
): Promise<{ translations: string[]; usedFallback: boolean }> {
  const client = getGeminiClient();
  if (!client || englishParagraphs.length === 0) {
    return {
      translations: englishParagraphs.map(
        (_, i) => `คำแปลภาษาไทยสำหรับย่อหน้าที่ ${i + 1} (ครูสามารถพิมพ์หรือแก้ไขข้อความนี้ได้)`
      ),
      usedFallback: true,
    };
  }

  try {
    const response = await client.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Translate each of the following ${englishParagraphs.length} English reading paragraphs into natural, student-friendly Thai in the exact same order.\n\n${englishParagraphs
        .map((p, idx) => `Paragraph ${idx + 1}: ${p}`)
        .join('\n\n')}`,
      config: {
        systemInstruction:
          'You are an experienced Thai English teacher translating reading passages for Thai students. Return accurate, natural Thai sentences matching each paragraph.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim());
    if (Array.isArray(parsed) && parsed.length === englishParagraphs.length) {
      return {
        translations: parsed.map((t) => String(t)),
        usedFallback: false,
      };
    }
  } catch (err) {
    console.error('Gemini translateParagraphsToThai error:', err);
  }

  return {
    translations: englishParagraphs.map(
      (_, i) => `คำแปลภาษาไทยสำหรับย่อหน้าที่ ${i + 1} (ครูสามารถพิมพ์หรือแก้ไขข้อความนี้ได้)`
    ),
    usedFallback: true,
  };
}

export async function suggestVocabularyFromPassage(params: {
  title: string;
  level: string;
  passages: { paragraphNumber: number; englishText: string }[];
}): Promise<{
  vocabulary: {
    word: string;
    partOfSpeech: string;
    englishMeaning: string;
    thaiMeaning: string;
    exampleSentence: string;
    paragraphRef: number;
  }[];
  usedFallback: boolean;
}> {
  const client = getGeminiClient();

  const fallbackVocab = () => {
    const stop = new Set([
      'about', 'after', 'again', 'could', 'every', 'first', 'found', 'great', 'house',
      'inside', 'later', 'little', 'might', 'never', 'other', 'people', 'place', 'should',
      'since', 'small', 'still', 'story', 'their', 'there', 'these', 'thing', 'think',
      'those', 'three', 'through', 'under', 'until', 'water', 'where', 'which', 'while',
      'would', 'years', 'young', 'being', 'before',
    ]);
    const items: {
      word: string;
      partOfSpeech: string;
      englishMeaning: string;
      thaiMeaning: string;
      exampleSentence: string;
      paragraphRef: number;
    }[] = [];
    const seen = new Set<string>();
    for (const p of params.passages) {
      const words = p.englishText.match(/\b[a-zA-Z]{6,}\b/g) || [];
      for (const raw of words) {
        const w = raw.toLowerCase();
        if (stop.has(w) || seen.has(w)) continue;
        seen.add(w);
        const sentence =
          p.englishText
            .split(/(?<=[.!?])\s+/)
            .find((s) => s.toLowerCase().includes(w)) || p.englishText;
        items.push({
          word: w,
          partOfSpeech: 'word',
          englishMeaning: `Key word appearing in Paragraph ${p.paragraphNumber}.`,
          thaiMeaning: `คำศัพท์สำคัญ (ย่อหน้าที่ ${p.paragraphNumber})`,
          exampleSentence: sentence.trim(),
          paragraphRef: p.paragraphNumber,
        });
        if (items.length >= 8) break;
      }
      if (items.length >= 8) break;
    }
    return items;
  };

  if (!client) {
    return { vocabulary: fallbackVocab(), usedFallback: true };
  }

  try {
    const passageText = params.passages
      .map((p) => `[Paragraph ${p.paragraphNumber}]\n${p.englishText}`)
      .join('\n\n');

    const response = await client.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Select 6 to 10 key vocabulary words directly from this reading passage ("${params.title}", level ${params.level}) that Thai students need to learn.\n\n${passageText}`,
      config: {
        systemInstruction:
          'Return only words that actually appear in the passage, using their exact base/text spelling found in the passage so highlighting matches. Provide simple English meanings, accurate Thai meanings, part of speech, an example sentence, and exact paragraphRef.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              word: { type: Type.STRING },
              partOfSpeech: { type: Type.STRING },
              englishMeaning: { type: Type.STRING },
              thaiMeaning: { type: Type.STRING },
              exampleSentence: { type: Type.STRING },
              paragraphRef: { type: Type.INTEGER },
            },
            required: [
              'word',
              'partOfSpeech',
              'englishMeaning',
              'thaiMeaning',
              'exampleSentence',
              'paragraphRef',
            ],
          },
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim());
    if (Array.isArray(parsed) && parsed.length > 0) {
      return { vocabulary: parsed, usedFallback: false };
    }
  } catch (err) {
    console.error('Gemini suggestVocabularyFromPassage error:', err);
  }

  return { vocabulary: fallbackVocab(), usedFallback: true };
}

export interface GeneratedQuestionDraft {
  questionType: QuestionType;
  questionText: string;
  options: string[];
  points: number;
  maxAttempts: number;
  hint1: string;
  hint2: string;
  hint3: string;
  paragraphRef: number;
  isBonus?: boolean;
  correctAnswer: string;
  acceptedAnswers: string[];
  explanation: string;
}

export interface GeneratedMissionDraft {
  missionTitle: string;
  missionType: MissionType;
  description: string;
  secretCode: string;
  passScore: number;
  questions: GeneratedQuestionDraft[];
}

export async function generateMissionsFromPassage(params: {
  title: string;
  level: string;
  difficultyMode: DifficultyMode;
  missionCount: number;
  questionsPerMission: number;
  passages: { paragraphNumber: number; englishText: string }[];
  vocabulary: { word: string; thaiMeaning: string; paragraphRef: number }[];
}): Promise<{ missions: GeneratedMissionDraft[]; usedFallback: boolean }> {
  const client = getGeminiClient();
  const count = Math.min(5, Math.max(1, params.missionCount));
  const qPerMission = Math.min(5, Math.max(1, params.questionsPerMission));
  const choiceCount = params.difficultyMode === 'easy' ? 3 : 4;
  const passRatio =
    params.difficultyMode === 'easy' ? 0.6 : params.difficultyMode === 'medium' ? 0.75 : 0.8;

  const missionTemplates: { title: string; type: MissionType; desc: string }[] = [
    {
      title: 'Vocabulary Hunt',
      type: 'VOCABULARY',
      desc: 'ค้นหาความหมายของคำศัพท์สำคัญจากบริบทในเรื่อง',
    },
    {
      title: 'Main Idea Detective',
      type: 'MAIN_IDEA',
      desc: 'จับใจความสำคัญของเรื่องและเหตุการณ์หลัก',
    },
    {
      title: 'Truth or Hoax?',
      type: 'TRUE_FALSE',
      desc: 'ตรวจสอบว่าข้อความต่อไปนี้ตรงกับเนื้อเรื่องหรือไม่',
    },
    {
      title: 'Evidence Hunter',
      type: 'EVIDENCE_HUNT',
      desc: 'ค้นหาประโยคหลักฐานที่สนับสนุนคำตอบจากย่อหน้า',
    },
    {
      title: 'Timeline Puzzle',
      type: 'TIMELINE',
      desc: 'เรียงลำดับเหตุการณ์สำคัญที่เกิดขึ้นในเรื่อง',
    },
  ];

  const buildFallbackMissions = (): GeneratedMissionDraft[] => {
    const missions: GeneratedMissionDraft[] = [];
    for (let mIdx = 0; mIdx < count; mIdx++) {
      const tpl = missionTemplates[mIdx % missionTemplates.length];
      const para = params.passages[mIdx % Math.max(1, params.passages.length)] || {
        paragraphNumber: 1,
        englishText: params.title,
      };
      const sentences = para.englishText
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const keySentence = sentences[0] || para.englishText;

      const questions: GeneratedQuestionDraft[] = [];
      for (let qIdx = 0; qIdx < qPerMission; qIdx++) {
        const vocab = params.vocabulary[(mIdx * qPerMission + qIdx) % Math.max(1, params.vocabulary.length)];
        if (tpl.type === 'VOCABULARY' && vocab) {
          const distractors = params.vocabulary
            .filter((v) => v.word !== vocab.word)
            .slice(0, choiceCount - 1)
            .map((v) => v.thaiMeaning);
          while (distractors.length < choiceCount - 1) {
            distractors.push(`ความหมายอื่น (${distractors.length + 1})`);
          }
          const options = [vocab.thaiMeaning, ...distractors].slice(0, choiceCount);
          questions.push({
            questionType: 'MULTIPLE_CHOICE',
            questionText: `In Paragraph ${vocab.paragraphRef}, what does "${vocab.word}" mean?`,
            options,
            points: 10,
            maxAttempts: 3,
            hint1: `ดูคำว่า "${vocab.word}" ในประโยคเพื่อเดาความหมายจากบริบท`,
            hint2: `คำนี้อยู่ในย่อหน้าที่ ${vocab.paragraphRef}`,
            hint3: `ตรวจสอบรายการคำศัพท์ของย่อหน้าที่ ${vocab.paragraphRef}`,
            paragraphRef: vocab.paragraphRef,
            correctAnswer: vocab.thaiMeaning,
            acceptedAnswers: [vocab.thaiMeaning],
            explanation: `"${vocab.word}" มีความหมายว่า "${vocab.thaiMeaning}" ในย่อหน้าที่ ${vocab.paragraphRef}`,
          });
        } else if (tpl.type === 'TRUE_FALSE') {
          questions.push({
            questionType: 'TRUE_FALSE',
            questionText: `According to Paragraph ${para.paragraphNumber}: "${keySentence}" — Is this statement True or False?`,
            options: ['True', 'False'],
            points: 10,
            maxAttempts: 2,
            hint1: 'เทียบประโยคนี้กับข้อมูลในบทอ่านตรง ๆ',
            hint2: `อ่านย่อหน้าที่ ${para.paragraphNumber}`,
            hint3: 'สังเกตคำนามและกริยาว่าตรงกับเนื้อเรื่องหรือไม่',
            paragraphRef: para.paragraphNumber,
            correctAnswer: 'True',
            acceptedAnswers: ['True'],
            explanation: `ประโยคนี้ปรากฏตรงตามข้อมูลในย่อหน้าที่ ${para.paragraphNumber}`,
          });
        } else {
          const optA = keySentence;
          const opts = [optA, 'Something not mentioned in the story', 'An unrelated event later'];
          questions.push({
            questionType: 'MULTIPLE_CHOICE',
            questionText: `Which detail is directly supported by Paragraph ${para.paragraphNumber}?`,
            options: opts.slice(0, choiceCount),
            points: 10,
            maxAttempts: 3,
            hint1: 'มองหาข้อมูลที่เขียนไว้ชัดเจนในเนื้อเรื่อง',
            hint2: `คำตอบอยู่ในย่อหน้าที่ ${para.paragraphNumber}`,
            hint3: `เริ่มอ่านตั้งแต่ประโยคแรกของย่อหน้าที่ ${para.paragraphNumber}`,
            paragraphRef: para.paragraphNumber,
            correctAnswer: optA,
            acceptedAnswers: [optA],
            explanation: `ข้อมูลนี้ระบุไว้โดยตรงในย่อหน้าที่ ${para.paragraphNumber}`,
          });
        }
      }

      // Add 1 Bonus Challenge per mission
      questions.push({
        questionType: 'MULTIPLE_CHOICE',
        questionText: `Bonus Check (Paragraph ${para.paragraphNumber}): Which clue best summarizes this section?`,
        options: [
          keySentence,
          'None of the characters appear here',
          'The passage gives no details about this event',
        ].slice(0, choiceCount),
        points: 10,
        maxAttempts: 2,
        hint1: 'ดูประโยคใจความหลักของย่อหน้านี้',
        hint2: `ทบทวนย่อหน้าที่ ${para.paragraphNumber}`,
        hint3: 'เลือกข้อความที่ตรงกับประโยคจริงในเรื่อง',
        paragraphRef: para.paragraphNumber,
        isBonus: true,
        correctAnswer: keySentence,
        acceptedAnswers: [keySentence],
        explanation: `คำตอบนี้สรุปใจความของย่อหน้าที่ ${para.paragraphNumber} ได้ถูกต้อง`,
      });

      const totalMainPts = questions.filter((q) => !q.isBonus).reduce((s, q) => s + q.points, 0);
      missions.push({
        missionTitle: tpl.title,
        missionType: tpl.type,
        description: tpl.desc,
        secretCode: String(((mIdx + 3) * 7) % 10),
        passScore: Math.max(10, Math.round((totalMainPts * passRatio) / 10) * 10),
        questions,
      });
    }
    return missions;
  };

  if (!client) {
    return { missions: buildFallbackMissions(), usedFallback: true };
  }

  try {
    const passageText = params.passages
      .map((p) => `[Paragraph ${p.paragraphNumber}]\n${p.englishText}`)
      .join('\n\n');
    const vocabText = params.vocabulary
      .map((v) => `${v.word} (${v.thaiMeaning}, P${v.paragraphRef})`)
      .join(', ');

    const difficultyGuide =
      params.difficultyMode === 'easy'
        ? `EASY MODE: Use short, clear English questions suitable for learners with limited English. Every MULTIPLE_CHOICE question MUST have exactly 3 concise options.`
        : params.difficultyMode === 'medium'
        ? `MEDIUM MODE: Standard M.5 comprehension questions. Every MULTIPLE_CHOICE question should have 4 options.`
        : `CHALLENGING MODE: Deeper inference and evidence-hunting questions. Include 4 options and precise reading reasoning.`;

    const response = await client.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Create ${count} reading escape room missions for "${params.title}" (Level ${params.level}).
${difficultyGuide}

Each mission MUST contain:
- ${qPerMission} main questions (each worth 10 points)
- 1 extra Bonus Challenge question (marked isBonus: true, worth 10 points)

Strictly ground every question, option, correctAnswer, and hint in this passage:
${passageText}

Key vocabulary: ${vocabText || 'None provided'}`,
      config: {
        systemInstruction: `You are an expert English reading curriculum designer for Thai secondary students.
Rules:
1. Keep questionText, options, and correctAnswer in clear English (except Thai meaning checks if testing vocabulary translation).
2. Write hint1, hint2, hint3, description, and explanation in clear, encouraging Thai so students can scaffold easily.
3. For MULTIPLE_CHOICE / TRUE_FALSE / EVIDENCE_SELECTION, correctAnswer MUST exactly match one string in options[].
4. Set secretCode to a single digit "0"-"9".
5. Set passScore to roughly ${Math.round(passRatio * 100)}% of the main question total points.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              missionTitle: { type: Type.STRING },
              missionType: {
                type: Type.STRING,
                enum: ['VOCABULARY', 'MAIN_IDEA', 'TRUE_FALSE', 'EVIDENCE_HUNT', 'TIMELINE'],
              },
              description: { type: Type.STRING },
              secretCode: { type: Type.STRING },
              passScore: { type: Type.INTEGER },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionType: {
                      type: Type.STRING,
                      enum: ['MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANKS', 'EVIDENCE_SELECTION'],
                    },
                    questionText: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    points: { type: Type.INTEGER },
                    maxAttempts: { type: Type.INTEGER },
                    hint1: { type: Type.STRING },
                    hint2: { type: Type.STRING },
                    hint3: { type: Type.STRING },
                    paragraphRef: { type: Type.INTEGER },
                    isBonus: { type: Type.BOOLEAN },
                    correctAnswer: { type: Type.STRING },
                    acceptedAnswers: { type: Type.ARRAY, items: { type: Type.STRING } },
                    explanation: { type: Type.STRING },
                  },
                  required: [
                    'questionType',
                    'questionText',
                    'options',
                    'points',
                    'maxAttempts',
                    'hint1',
                    'hint2',
                    'hint3',
                    'paragraphRef',
                    'isBonus',
                    'correctAnswer',
                    'acceptedAnswers',
                    'explanation',
                  ],
                },
              },
            },
            required: ['missionTitle', 'missionType', 'description', 'secretCode', 'passScore', 'questions'],
          },
        },
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim());
    if (Array.isArray(parsed) && parsed.length > 0) {
      return { missions: parsed as GeneratedMissionDraft[], usedFallback: false };
    }
  } catch (err) {
    console.error('Gemini generateMissionsFromPassage error:', err);
  }

  return { missions: buildFallbackMissions(), usedFallback: true };
}
