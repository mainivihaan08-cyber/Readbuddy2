import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality, Type, ThinkingLevel } from '@google/genai';
import dotenv from 'dotenv';
import { parseSourcePageText } from './src/services/pageContentExtractor.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const port = process.env.PORT || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Audio Transcription route using gemini-3.5-transcribe
app.post('/api/transcribe', async (req, res) => {
  try {
    if (!ai) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }

    const { audioData, mimeType = 'audio/webm' } = req.body;
    if (!audioData) {
      return res.status(400).json({ error: 'Missing audioData parameter' });
    }

    // Call gemini-3.5-transcribe model
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          {
            inlineData: {
              data: audioData,
              mimeType: mimeType,
            },
          },
          {
            text: 'Transcribe the spoken audio verbatim. The speaker is an Indian student speaking Indian English or Hindi. Preserve spoken words, false starts, and repetitions without adding conversational commentary.',
          },
        ],
      },
    });

    const transcript = response.text?.trim() || '';
    res.json({ transcript });
  } catch (error: any) {
    console.error('[API] /api/transcribe error:', error);
    res.status(500).json({ error: error.message || 'Audio transcription failed' });
  }
});

// Deep AI Speech & Voice Coach 31-step report generation
app.post('/api/speech-coach-report', async (req, res) => {
  try {
    if (!ai) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }

    const { audioData, mimeType = 'audio/webm', transcript, targetText, childName, grade } = req.body;

    const parts: any[] = [];
    if (audioData) {
      parts.push({
        inlineData: {
          data: audioData,
          mimeType: mimeType,
        },
      });
    }

    const promptText = `
You are ReadBuddy's advanced AI Speech & Voice Coach.
Your task is to deeply analyze the user's speech audio recording and provide an evidence-based, highly specific speech-performance report.

Recording Context:
Target Reading Passage: "${targetText || 'General Oral Reading Practice'}"
Speaker / Child: "${childName || 'Student'}" (Grade: ${grade || 'CBSE Class 6'})
${transcript ? `Transcribed Spoken Text: "${transcript}"` : ''}

You are simultaneously acting as:
1. Speech Coach
2. Public Speaking Coach
3. Voice Coach
4. Linguistic Analyst
5. Pronunciation Coach
6. Communication Coach
7. Rhetorical/Speech Structure Analyst
8. Audio Performance Analyst

Return the final report in this exact 31-step order:
1. EXECUTIVE SUMMARY
2. AUDIO METRICS
3. TRANSCRIPT (A. RAW TRANSCRIPT, B. CLEAN TRANSCRIPT)
4. CLEAN TRANSCRIPT
5. SPEECH STRUCTURE
6. PACING & WPM
7. PAUSE ANALYSIS
8. FILLER ANALYSIS
9. VOICE ANALYSIS
10. ARTICULATION
11. PRONUNCIATION
12. STRESS & EMPHASIS
13. RHYTHM & PROSODY
14. BREATHING & VOCAL CONTROL
15. LANGUAGE & WORD CHOICE
16. RHETORICAL TECHNIQUES
17. PERSUASION
18. STORYTELLING
19. AUDIENCE ENGAGEMENT
20. EMOTIONAL DELIVERY
21. AUDIBLE CONFIDENCE INDICATORS
22. TIMESTAMP BREAKDOWN
23. HIGH-IMPACT IMPROVEMENTS
24. STRENGTHS
25. SENTENCE-LEVEL COACHING
26. PERSONALIZED EXERCISES
27. 5-MINUTE PRACTICE PLAN
28. 15-MINUTE PRACTICE PLAN
29. 30-MINUTE PRACTICE PLAN
30. NEXT RECORDING CHECKLIST
31. AUDIO-ONLY LIMITATIONS

Adhere strictly to all Core Rules:
1. Analyze the actual recording, not generic speaking advice.
2. Be specific, measurable, and actionable.
3. Do not invent information that cannot be determined from the audio.
4. If something cannot be assessed from audio alone, explicitly write: "Not assessable from audio."
5. Never infer psychological or medical conditions from someone's voice.
6. Do not say that a speaker "is nervous", "is insecure", etc. Instead describe observable audio characteristics.
7. Distinguish clearly between: Observable fact, Interpretation, Recommendation.
8. For visual attributes (eye contact, facial expressions, hand gestures, posture), explicitly write: "Not assessable from audio."
9. The child is a Hindi-medium Indian student. Accept Indian English accent as correct. Judge only whether the intended word was said, not whether it sounds American or British.
`;

    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: { parts },
    });

    const report = response.text || '';
    res.json({ report });
  } catch (error: any) {
    console.error('[API] /api/speech-coach-report error:', error);
    res.status(500).json({ error: error.message || 'Speech coach report generation failed' });
  }
});

// Live API WebSocket connection handling (model gemini-3.8-live) and fallback HMR/Vite socket
const liveWss = new WebSocketServer({ noServer: true });
const fallbackWss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const pathname = request.url ? new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname : '/';
  if (pathname === '/live') {
    liveWss.handleUpgrade(request, socket, head, (ws) => {
      liveWss.emit('connection', ws, request);
    });
  } else {
    // Gracefully accept Vite or browser WebSocket requests with standard connected message
    fallbackWss.handleUpgrade(request, socket, head, (ws) => {
      try {
        ws.send(JSON.stringify({ type: 'connected' }));
      } catch {}
      ws.on('message', () => {});
    });
  }
});

liveWss.on('connection', async (clientWs) => {
  console.log('[Live API] Client connected to /live');

  if (!ai) {
    clientWs.send(JSON.stringify({ error: 'GEMINI_API_KEY is not configured on the server.' }));
    clientWs.close();
    return;
  }

  try {
    const session = await ai.live.connect({
      model: 'gemini-3.8-live',
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } },
        },
        systemInstruction:
          'You are Buddy, the friendly and supportive AI reading teacher in ReadBuddy for Indian school children. Speak in a clear, neutral Indian English accent, like a friendly Indian school teacher. Speak slowly and clearly, each word distinctly. Choose a calm, encouraging tone. The child is a Hindi-medium Indian student. Accept Indian English accent as correct. Judge only whether the intended word was said, not whether it sounds American or British. Keep answers encouraging, bite-sized (1-3 sentences), and fun.',
      },
      callbacks: {
        onmessage: (message: LiveServerMessage) => {
          const audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          const text = message.serverContent?.modelTurn?.parts?.[0]?.text;
          if (audio) {
            clientWs.send(JSON.stringify({ audio }));
          }
          if (text) {
            clientWs.send(JSON.stringify({ text }));
          }
          if (message.serverContent?.interrupted) {
            clientWs.send(JSON.stringify({ interrupted: true }));
          }
          if (message.serverContent?.turnComplete) {
            clientWs.send(JSON.stringify({ turnComplete: true }));
          }
        },
        onerror: (err) => {
          console.error('[Live API] Session error:', err);
          clientWs.send(JSON.stringify({ error: err.message }));
        },
        onclose: () => {
          console.log('[Live API] Session closed');
          clientWs.send(JSON.stringify({ closed: true }));
        },
      },
    });

    clientWs.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        }
        if (msg.text) {
          session.sendRealtimeInput({
            text: msg.text,
          });
        }
      } catch (err) {
        console.error('[Live API] Error forwarding message from client:', err);
      }
    });

    clientWs.on('close', () => {
      console.log('[Live API] Client disconnected');
      try {
        session.close();
      } catch {}
    });
  } catch (err: any) {
    console.error('[Live API] Connection error:', err);
    clientWs.send(JSON.stringify({ error: err.message || 'Failed to connect to Live API' }));
    clientWs.close();
  }
});

// Book page OCR & exact source extraction with multi-model fallback (gemini-3.8-flash -> gemini-3.1-flash-lite -> gemini-flash-latest)
app.post('/api/parse-book-page', async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  try {
    const { imageData, language = 'en', chapterName = '', pageNumber = 1 } = req.body;
    if (!imageData) {
      return res.status(400).json({ error: 'Missing imageData parameter' });
    }

    // Dynamic mimeType detection
    let mimeType = 'image/jpeg';
    const match = imageData.match(/^data:([a-zA-Z0-9+.-]+\/[a-zA-Z0-9+.-]+);base64,/);
    if (match) {
      mimeType = match[1];
    }
    const base64Data = imageData.replace(/^data:[a-zA-Z0-9+.-]+\/[a-zA-Z0-9+.-]+;base64,/, '');

    const promptText = `You are a precision Optical Character Recognition (OCR) and layout-aware document transcription engine.
Transcribe all visible printed text from this page image in ${
      language === 'hi' ? 'Hindi (हिन्दी)' : 'English'
    }${chapterName ? ` (Chapter: "${chapterName}")` : ''} with 100% literal accuracy and classify each text element by its role.

CRITICAL RULES:
1. LITERAL SOURCE GROUNDING ONLY:
- Transcribe EXACTLY and VERBATIM every word, heading, instruction, and card text printed on this page.
- NEVER invent, generate, predict, or add any words that are NOT visibly printed on the page image.
- Do NOT generate thematic vocabulary (never add words like "courage", "adventure", "journey", "treasure", "forest", "kingdom" unless they are explicitly printed on this page).

2. ROLE CLASSIFICATION BASED ON PAGE LAYOUT:
- pageTitle: Top title of page (e.g. "Practice These Words", "Phonics Practice").
- instructions: Practice instructions (e.g. "Say each word clearly. Take your time.", "Read the words aloud.").
- groups: For pages with word groups / card grids (e.g. "Group 1 - PIN (short i)", "Group 2 - PEN (short e)"):
  * groupNumber: integer group index (1, 2, 3...)
  * headingText: full group heading verbatim as printed (e.g. "Group 1 - PIN (short i)")
  * exampleWord: prominent/example word if present (e.g. "PIN")
  * targetSound: target sound described in heading (e.g. "short i", "short e", "short u", "sh sound", "P / L")
  * practiceWords: ONLY the individual practice words listed under picture cards or in that group grid (e.g. ["pin", "pig", "sit", "big"]). Keep words in lowercase or as printed under cards.
- storySentences: Full reading sentences/story lines if printed on page (do NOT include instructions here).
- uncertainWords: Any words where print is blurry or uncertain.

3. RETURN JSON:
{
  "rawText": "Complete verbatim text from entire page...",
  "pageTitle": "Title if present",
  "instructions": ["Instruction 1", "Instruction 2"],
  "groups": [
    {
      "groupNumber": 1,
      "headingText": "Group 1 - PIN (short i)",
      "exampleWord": "PIN",
      "targetSound": "short i",
      "practiceWords": ["pin", "pig", "sit", "big"]
    }
  ],
  "storySentences": [],
  "uncertainWords": []
}`;

    // Multi-model resilience: Try 3.8-flash first, fallback to 3.1-flash-lite, then gemini-flash-latest
    const modelsToTry = ['gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
    let response: any = null;
    let lastError: any = null;

    for (const model of modelsToTry) {
      try {
        response = await ai.models.generateContent({
          model,
          contents: [
            {
              inlineData: {
                data: base64Data,
                mimeType: mimeType,
              },
            },
            {
              text: promptText,
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                rawText: {
                  type: Type.STRING,
                  description: 'Complete verbatim text extracted from the page image exactly as printed.',
                },
                pageTitle: {
                  type: Type.STRING,
                  description: 'Page title or heading if present.',
                },
                instructions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Instructions printed on page.',
                },
                groups: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      groupNumber: { type: Type.INTEGER },
                      headingText: { type: Type.STRING },
                      exampleWord: { type: Type.STRING },
                      targetSound: { type: Type.STRING },
                      practiceWords: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ['headingText', 'practiceWords'],
                  },
                },
                storySentences: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Story sentences if printed on page.',
                },
                uncertainWords: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Any words from the page that were blurry or low confidence.',
                },
              },
              required: ['rawText'],
            },
          },
        });

        if (response && response.text) {
          break; // Successfully got response
        }
      } catch (err: any) {
        lastError = err;
        console.warn(`[API] /api/parse-book-page model ${model} failed, trying next fallback:`, err.message || err);
      }
    }

    let rawOutput = (response?.text || '').trim();
    if (rawOutput.startsWith('```json')) {
      rawOutput = rawOutput.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (rawOutput.startsWith('```')) {
      rawOutput = rawOutput.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    let parsedJson: any = null;
    if (rawOutput) {
      try {
        parsedJson = JSON.parse(rawOutput);
      } catch (jsonErr) {
        console.warn('[API] /api/parse-book-page JSON parse error, falling back to text parsing');
      }
    }

    const rawExtractedText = (parsedJson?.rawText || rawOutput || '').trim();
    const storySentences: string[] = Array.isArray(parsedJson?.storySentences) ? parsedJson.storySentences.filter(Boolean) : [];

    // Deterministic rule-based parsing on rawExtractedText
    let finalResult = parseSourcePageText(
      rawExtractedText,
      language as any,
      Number(pageNumber) || 1,
      parsedJson?.uncertainWords || []
    );

    // If storySentences were returned by AI, integrate them into readingSentences
    if (storySentences.length > 0 && finalResult.readingSentences.length === 0) {
      finalResult = {
        ...finalResult,
        lines: storySentences,
        readingSentences: storySentences.map((s, idx) => ({
          id: `sent-${idx}`,
          text: s,
          isFromStory: true,
          isInstruction: false,
          selected: true,
        })),
      };
    }

    return res.status(200).json({ result: finalResult });
  } catch (error: any) {
    console.error('[API] /api/parse-book-page error:', error);
    return res.status(500).json({ error: error.message || 'Book page parsing failed' });
  }
});

// Auto-refill word bank via Gemini (gemini-4-hydrogen) when fewer than 20 unseen items remain
app.post('/api/refill-word-bank', async (req, res) => {
  res.setHeader('Content-Type', 'application/json');

  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }

    const levelNumber = Number(req.body?.levelNumber);
    if (![1, 2, 3].includes(levelNumber)) {
      return res.status(400).json({ error: 'levelNumber must be 1, 2, or 3.' });
    }

    const stageNumber = req.body?.stage ? Number(req.body.stage) : undefined;
    const requestedCount = Math.min(30, Math.max(10, Number(req.body?.count) || 30));
    const rawExclude: string[] = Array.isArray(req.body?.excludeItems)
      ? req.body.excludeItems.filter((x: unknown) => typeof x === 'string')
      : [];

    const normalizeText = (s: string) =>
      s.trim().toLowerCase().replace(/[.!?]+$/g, '').replace(/\s+/g, ' ');

    const excludeSet = new Set(rawExclude.map(normalizeText).filter(Boolean));
    // Keep prompt exclude list bounded for speed & token efficiency
    const excludePreview = Array.from(excludeSet).slice(-350).join(', ');

    const levelGuidance =
      levelNumber === 1
        ? `Generate ${requestedCount} beginner English SINGLE WORDS (1 word only, no spaces) suitable for Class 6-7 Hindi-medium beginners.${
            stageNumber ? ` Focus on Stage ${stageNumber} difficulty.` : ' Mix stages 1-4 (very easy, CVC, blends/digraphs, familiar 2-3 syllable words).'
          }`
        : levelNumber === 2
        ? `Generate ${requestedCount} beginner English 2-to-3 WORD COMBINATIONS/PHRASES (e.g., "warm milk", "clean desk", "bright sky") suitable for Class 6-7 Hindi-medium beginners.`
        : `Generate ${requestedCount} beginner English SHORT SENTENCES (3 to 7 simple words each, ending with a period or question mark) suitable for Class 6-7 Hindi-medium beginners.`;

    const promptText = `You are creating fresh English reading practice material for Indian Class 6-7 Hindi-medium beginner students.
${levelGuidance}

STRICT RULES:
1. Every item must be everyday, familiar, child-safe Indian school/home/nature vocabulary.
2. NEVER include any of these already-known items: [${excludePreview}]
3. No duplicates inside your response.
4. Provide simple English meaning ("meaningEn") and natural Hindi meaning in Devanagari ("meaningHi").
5. For Level 1, assign stage 1 (very easy), 2 (CVC), 3 (blends/digraphs), or 4 (multi-syllable).
6. Return ONLY valid JSON matching the schema.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: promptText,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  text: { type: Type.STRING, description: 'Single word (L1), 2-3 word phrase (L2), or short sentence (L3).' },
                  stage: { type: Type.INTEGER, description: '1, 2, 3, or 4 (for Level 1).' },
                  category: { type: Type.STRING, description: 'Short category like Animals, School, Food, Nature.' },
                  meaningEn: { type: Type.STRING, description: 'Short child-friendly English meaning.' },
                  meaningHi: { type: Type.STRING, description: 'Simple Hindi meaning in Devanagari.' },
                  focusSkill: { type: Type.STRING, description: 'Short phonics or grammar skill tag.' },
                  visualEmoji: { type: Type.STRING, description: 'Single matching emoji.' },
                },
                required: ['text', 'category', 'meaningEn', 'meaningHi'],
              },
            },
          },
          required: ['items'],
        },
      },
    });

    const rawText = (response.text || '{}').trim();
    let parsed: any = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.status(502).json({ error: 'Model returned invalid JSON.' });
    }

    const rawItems: any[] = Array.isArray(parsed?.items) ? parsed.items : [];
    const seen = new Set<string>(excludeSet);
    const validatedItems: any[] = [];

    for (const item of rawItems) {
      if (!item || typeof item.text !== 'string') continue;
      const text = item.text.trim().replace(/\s+/g, ' ');
      const norm = normalizeText(text);
      if (!norm || seen.has(norm)) continue;

      if (levelNumber === 1) {
        if (text.includes(' ') || !/^[a-zA-Z]{2,16}$/.test(text)) continue;
      } else if (levelNumber === 2) {
        const wc = text.split(' ').length;
        if (wc < 2 || wc > 3) continue;
      } else if (levelNumber === 3) {
        const wc = text.replace(/[.!?]+$/g, '').split(' ').filter(Boolean).length;
        if (wc < 3 || wc > 8) continue;
      }

      seen.add(norm);
      validatedItems.push({
        text: levelNumber === 1 ? text.toLowerCase() : levelNumber === 3 && !/[.!?]$/.test(text) ? `${text}.` : text,
        stage: [1, 2, 3, 4].includes(Number(item.stage)) ? Number(item.stage) : (norm.length <= 4 ? 2 : norm.length <= 6 ? 3 : 4),
        category: typeof item.category === 'string' && item.category.trim() ? item.category.trim().slice(0, 32) : 'Practice',
        meaningEn: typeof item.meaningEn === 'string' && item.meaningEn.trim() ? item.meaningEn.trim().slice(0, 120) : text,
        meaningHi: typeof item.meaningHi === 'string' && item.meaningHi.trim() ? item.meaningHi.trim().slice(0, 120) : text,
        focusSkill: typeof item.focusSkill === 'string' ? item.focusSkill.trim().slice(0, 48) : undefined,
        visualEmoji: typeof item.visualEmoji === 'string' ? item.visualEmoji.trim().slice(0, 4) : undefined,
      });

      if (validatedItems.length >= requestedCount) break;
    }

    return res.status(200).json({ items: validatedItems });
  } catch (error: any) {
    console.error('[API] /api/refill-word-bank error:', error);
    return res.status(500).json({ error: error.message || 'Word bank refill failed' });
  }
});

// Serve static public assets
app.use(express.static(path.join(__dirname, 'public')));

// Vite Middleware for development & static file serving for production
if (process.env.NODE_ENV !== 'production') {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: false,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  // Serve transformed index.html for all non-API GET requests
  app.use('*', async (req, res, next) => {
    if (req.method !== 'GET' || req.originalUrl.startsWith('/api') || req.originalUrl.startsWith('/live')) {
      return next();
    }
    try {
      const templatePath = path.resolve(__dirname, 'index.html');
      let template = fs.readFileSync(templatePath, 'utf-8');
      template = await vite.transformIndexHtml(req.originalUrl, template);
      const suppressionScript = `<script>
(function() {
  var origError = console.error;
  var origWarn = console.warn;
  console.error = function() {
    for (var i = 0; i < arguments.length; i++) {
      var arg = arguments[i];
      if (typeof arg === 'string' && (arg.indexOf('[vite]') !== -1 || arg.indexOf('websocket') !== -1 || arg.indexOf('WebSocket') !== -1)) {
        return;
      }
    }
    return origError.apply(console, arguments);
  };
  console.warn = function() {
    for (var i = 0; i < arguments.length; i++) {
      var arg = arguments[i];
      if (typeof arg === 'string' && (arg.indexOf('[vite]') !== -1 || arg.indexOf('websocket') !== -1 || arg.indexOf('WebSocket') !== -1)) {
        return;
      }
    }
    return origWarn.apply(console, arguments);
  };
})();
</script>`;
      template = template.replace(/<head[^>]*>/i, (m) => m + '\n' + suppressionScript);
      res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
    } catch (e: any) {
      if (vite && (vite as any).ssrFixStacktrace) {
        (vite as any).ssrFixStacktrace(e);
      }
      next(e);
    }
  });
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

server.listen(port, () => {
  console.log(`ReadBuddy server listening on port ${port}`);
});
