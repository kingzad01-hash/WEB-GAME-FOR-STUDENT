import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { Buffer } from 'node:buffer';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type, type Schema } from '@google/genai';
import { CONTENT_MODEL } from './src/config/studioConfig.ts';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

interface CurriculumStepEntry {
  step: number;
  materials: Array<{
    id: string;
    book: 'A1' | 'A2-1' | 'A2-2';
    lesson: number;
  }>;
}

interface CurriculumFile {
  steps: CurriculumStepEntry[];
}

type StudioPartType = 'kanji' | 'kaiwa' | 'dokkai';

type FileHandleInput =
  | { mode: 'fileUri'; fileUri: string; mimeType?: string; fileName?: string }
  | { mode: 'cache'; cacheId: string; fileName?: string }
  | { mode: 'inline'; base64: string; mimeType?: string; fileName?: string };

interface CachedPdfEntry {
  buffer: Buffer;
  fileName: string;
  createdAt: number;
}

const PORT = Number(process.env.PORT || 3000);
const INLINE_THRESHOLD_BYTES = 15 * 1024 * 1024;
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ITEMS = 40;

const STUDIO_SYSTEM_INSTRUCTION =
  'Kamu adalah penyusun kurikulum bahasa Jepang JFT-Basic (setara A2) untuk siswa Indonesia pemakai buku Irodori A1, A2-1, dan A2-2. ' +
  'Semua terjemahan, pengantar, petunjuk, dan umpan balik dalam bahasa Indonesia yang ramah dan jelas. ' +
  'Semua kata atau kalimat Jepang wajib memakai hiragana/katakana atau kanji disertai furigana di field furigana. ' +
  'Jangan mencontoh atau merujuk ke karya fiksi atau merek apa pun; buat nama tokoh, lokasi, dan cerita 100% original.';

const pdfBufferCache = new Map<string, CachedPdfEntry>();

function prunePdfCache(): void {
  const now = Date.now();
  for (const [key, entry] of pdfBufferCache.entries()) {
    if (now - entry.createdAt > CACHE_TTL_MS) {
      pdfBufferCache.delete(key);
    }
  }
  while (pdfBufferCache.size > MAX_CACHE_ITEMS) {
    const oldestKey = pdfBufferCache.keys().next().value;
    if (!oldestKey) break;
    pdfBufferCache.delete(oldestKey);
  }
}

function loadFirebaseRuntimeConfig(): FirebaseAppletConfig {
  const envApiKey = process.env.VITE_FIREBASE_API_KEY?.trim();
  const envProjectId = process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  const envDatabaseId = process.env.VITE_FIREBASE_DATABASE_ID?.trim();

  if (envApiKey && envProjectId) {
    return {
      apiKey: envApiKey,
      projectId: envProjectId,
      firestoreDatabaseId: envDatabaseId || '(default)',
    };
  }

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  return {
    projectId: parsed.projectId,
    apiKey: parsed.apiKey,
    firestoreDatabaseId: parsed.firestoreDatabaseId || '(default)',
  };
}

function loadCurriculumJson(): CurriculumFile {
  const curriculumPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/curriculum__1__a9e7ab37.json',
  );
  const raw = fs.readFileSync(curriculumPath, 'utf8');
  return JSON.parse(raw) as CurriculumFile;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'Akses Gemini API ditolak. Periksa pengaturan Secrets kunci Gemini di AI Studio.',
    };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('400')) {
    return {
      status: 400,
      message: `Permintaan ke Gemini ditolak: ${msg}`,
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'Kuota permintaan Gemini sedang penuh (429). Tunggu sebentar lalu ulangi bagian ini.',
    };
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return {
      status: 404,
      message: `Model atau berkas Gemini tidak ditemukan (${CONTENT_MODEL}): ${msg}`,
    };
  }
  return {
    status: 500,
    message: msg || 'Terjadi gangguan saat memproses dengan Gemini.',
  };
}

async function verifyAdminRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    if (!match) {
      res.status(401).json({ error: 'Token otentikasi tidak disertakan.' });
      return;
    }

    const idToken = match[1].trim();
    const fb = loadFirebaseRuntimeConfig();

    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fb.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Sesi masuk Google tidak valid atau kedaluwarsa.' });
      return;
    }

    const lookupData = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; emailVerified?: boolean; email?: string }>;
    };
    const userInfo = lookupData.users?.[0];
    if (!userInfo?.localId || userInfo.emailVerified !== true) {
      res.status(403).json({ error: 'Akun Google harus terverifikasi.' });
      return;
    }

    const databaseId = fb.firestoreDatabaseId || '(default)';
    const adminCheckRes = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fb.projectId)}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(userInfo.localId)}`,
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      },
    );

    if (!adminCheckRes.ok) {
      res.status(403).json({ error: 'Hanya pengajar/owner terdaftar di admins/{uid} yang dapat memakai Studio Konten.' });
      return;
    }

    next();
  } catch (error) {
    console.error('Gagal memverifikasi akses admin Studio Konten:', error);
    res.status(500).json({ error: 'Gagal memverifikasi hak akses admin.' });
  }
}

function resolveFilePart(handle: FileHandleInput): {
  part:
    | { fileData: { fileUri: string; mimeType: string } }
    | { inlineData: { data: string; mimeType: string } };
  fileName: string;
} {
  if (handle.mode === 'fileUri') {
    return {
      part: {
        fileData: {
          fileUri: handle.fileUri,
          mimeType: handle.mimeType || 'application/pdf',
        },
      },
      fileName: handle.fileName || 'materi.pdf',
    };
  }

  if (handle.mode === 'cache') {
    prunePdfCache();
    const cached = pdfBufferCache.get(handle.cacheId);
    if (!cached) {
      const err = new Error('CACHE_EXPIRED');
      err.name = 'CacheExpiredError';
      throw err;
    }
    return {
      part: {
        inlineData: {
          data: cached.buffer.toString('base64'),
          mimeType: 'application/pdf',
        },
      },
      fileName: handle.fileName || cached.fileName,
    };
  }

  return {
    part: {
      inlineData: {
        data: handle.base64,
        mimeType: handle.mimeType || 'application/pdf',
      },
    },
    fileName: handle.fileName || 'materi.pdf',
  };
}

const classifySchema: Schema = {
  type: Type.OBJECT,
  properties: {
    book: {
      type: Type.STRING,
      enum: ['A1', 'A2-1', 'A2-2'],
      description: 'Nama buku Irodori yang sesuai dengan isi PDF.',
    },
    lessons: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
      description: 'Daftar nomor pelajaran (Lesson) 1-18 yang ada pada PDF.',
    },
    confidence: {
      type: Type.NUMBER,
      description: 'Tingkat keyakinan klasifikasi antara 0.0 hingga 1.0.',
    },
  },
  required: ['book', 'lessons', 'confidence'],
};

const kanjiResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          kanji: { type: Type.STRING },
          onyomi: { type: Type.ARRAY, items: { type: Type.STRING } },
          kunyomi: { type: Type.ARRAY, items: { type: Type.STRING } },
          meaning_id: { type: Type.STRING },
          stepId: { type: Type.INTEGER },
          materialIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          examples: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                jp: { type: Type.STRING },
                furigana: { type: Type.STRING },
                meaning_id: { type: Type.STRING },
              },
              required: ['jp', 'furigana', 'meaning_id'],
            },
          },
          distractors: { type: Type.ARRAY, items: { type: Type.STRING } },
          needs_review: { type: Type.BOOLEAN },
        },
        required: [
          'id',
          'kanji',
          'onyomi',
          'kunyomi',
          'meaning_id',
          'stepId',
          'materialIds',
          'examples',
          'distractors',
          'needs_review',
        ],
      },
    },
  },
  required: ['items'],
};

const kaiwaResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          sceneId: { type: Type.STRING },
          stepId: { type: Type.INTEGER },
          materialIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          title_id: { type: Type.STRING },
          setting: { type: Type.STRING },
          characters: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                name: { type: Type.STRING },
                role_id: { type: Type.STRING },
                look: {
                  type: Type.STRING,
                  enum: ['traveler', 'villager', 'elder', 'merchant'],
                },
              },
              required: ['id', 'name', 'role_id'],
            },
          },
          nodes: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                speaker: { type: Type.STRING },
                speakerId: { type: Type.STRING },
                expression: {
                  type: Type.STRING,
                  enum: ['netral', 'senang', 'bingung'],
                },
                jp: { type: Type.STRING },
                furigana: { type: Type.STRING },
                romaji: { type: Type.STRING },
                translation_id: { type: Type.STRING },
                next: { type: Type.STRING },
                choices: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      jp: { type: Type.STRING },
                      furigana: { type: Type.STRING },
                      romaji: { type: Type.STRING },
                      translation_id: { type: Type.STRING },
                      quality: {
                        type: Type.STRING,
                        enum: ['best', 'ok', 'rude', 'wrong'],
                      },
                      feedback_id: { type: Type.STRING },
                      next: { type: Type.STRING },
                      affinityDelta: { type: Type.INTEGER },
                    },
                    required: [
                      'jp',
                      'furigana',
                      'translation_id',
                      'quality',
                      'feedback_id',
                      'next',
                      'affinityDelta',
                    ],
                  },
                },
              },
              required: [
                'id',
                'speaker',
                'jp',
                'furigana',
                'romaji',
                'translation_id',
              ],
            },
          },
          hyogenUnlocks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                jp: { type: Type.STRING },
                furigana: { type: Type.STRING },
                romaji: { type: Type.STRING },
                meaning_id: { type: Type.STRING },
                usage_id: { type: Type.STRING },
              },
              required: ['jp', 'furigana', 'meaning_id', 'usage_id'],
            },
          },
        },
        required: [
          'sceneId',
          'stepId',
          'materialIds',
          'title_id',
          'setting',
          'characters',
          'nodes',
          'hyogenUnlocks',
        ],
      },
    },
  },
  required: ['items'],
};

const dokkaiResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          caseId: { type: Type.STRING },
          stepId: { type: Type.INTEGER },
          materialIds: { type: Type.ARRAY, items: { type: Type.STRING } },
          title_id: { type: Type.STRING },
          intro_id: { type: Type.STRING },
          setting: {
            type: Type.STRING,
            enum: [
              'penginapan',
              'pasar_sungai',
              'perpustakaan_tua',
              'stasiun_kereta_uap',
              'menara',
            ],
          },
          mini: { type: Type.BOOLEAN },
          documents: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                title_id: { type: Type.STRING },
                type: {
                  type: Type.STRING,
                  enum: ['notice', 'email', 'schedule', 'sign', 'story'],
                },
                jp: { type: Type.ARRAY, items: { type: Type.STRING } },
                furigana: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['id', 'title_id', 'type', 'jp', 'furigana'],
            },
          },
          clues: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                docId: { type: Type.STRING },
                sentenceIndex: { type: Type.INTEGER },
                explanation_id: { type: Type.STRING },
              },
              required: ['id', 'docId', 'sentenceIndex', 'explanation_id'],
            },
          },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                prompt_id: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                answer: { type: Type.INTEGER },
                clueIds: { type: Type.ARRAY, items: { type: Type.STRING } },
                explanation_id: { type: Type.STRING },
              },
              required: [
                'id',
                'prompt_id',
                'options',
                'answer',
                'clueIds',
                'explanation_id',
              ],
            },
          },
          suspects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                name: { type: Type.STRING },
                profile_jp: { type: Type.STRING },
                profile_furigana: { type: Type.STRING },
                profile_id: { type: Type.STRING },
              },
              required: ['id', 'name', 'profile_jp', 'profile_furigana'],
            },
          },
          solution: {
            type: Type.OBJECT,
            properties: {
              suspectId: { type: Type.STRING },
              supportingClueIds: { type: Type.ARRAY, items: { type: Type.STRING } },
              reasoning_id: { type: Type.STRING },
            },
            required: ['suspectId', 'supportingClueIds', 'reasoning_id'],
          },
        },
        required: [
          'caseId',
          'stepId',
          'materialIds',
          'title_id',
          'intro_id',
          'setting',
          'mini',
          'documents',
          'clues',
          'questions',
          'suspects',
          'solution',
        ],
      },
    },
  },
  required: ['items'],
};

function buildPartPrompt(params: {
  stepId: number;
  part: StudioPartType;
  materials: string[];
  targetMaterials?: string[];
  mini?: boolean;
  startIndex?: number;
  existingTitles?: string[];
}): string {
  const paddedStep = String(params.stepId).padStart(2, '0');
  const materialList = (
    params.targetMaterials && params.targetMaterials.length > 0
      ? params.targetMaterials
      : params.materials
  ).join(', ');
  const startNum = Math.max(1, params.startIndex || 1);

  if (params.part === 'kanji') {
    return [
      `Susun daftar 12 hingga 20 item kanji/kosakata penting untuk STEP ${params.stepId} (materi: ${materialList}) berdasarkan PDF terlampir.`,
      `Gunakan format id berurutan mulai dari "k${paddedStep}-001", "k${paddedStep}-002", dst.`,
      `Setiap item wajib memiliki stepId=${params.stepId}, materialIds dari daftar [${materialList}], onyomi, kunyomi (pakai hiragana/katakana), meaning_id (bahasa Indonesia singkat), tepat 2 examples ({ jp, furigana, meaning_id }), dan 3 sampai 5 distractors berupa bacaan pengalih yang masuk akal.`,
      `Jika PDF hanya memuat kosakata tanpa daftar kanji baru, pilih kata kunci dari topik tersebut bersama kanji dasar yang relevan dan tandai needs_review=true. Jika jelas bersumber dari kanji materi, needs_review=false.`,
    ].join('\n');
  }

  if (params.part === 'kaiwa') {
    const firstId = `s${paddedStep}-${String(startNum).padStart(2, '0')}`;
    const secondId = `s${paddedStep}-${String(startNum + 1).padStart(2, '0')}`;
    const existingNote =
      params.existingTitles && params.existingTitles.length > 0
        ? `Jangan ulangi judul/topik yang sudah dibuat sebelumnya: ${params.existingTitles.join('; ')}.`
        : '';

    return [
      `Susun 1 sampai 2 adegan percakapan visual novel untuk STEP ${params.stepId} fokus materi [${materialList}] berdasarkan dialog dan ekspresi pada PDF terlampir.`,
      `Gunakan sceneId "${firstId}" (dan "${secondId}" jika membuat 2 scene), stepId=${params.stepId}, materialIds dari [${materialList}].`,
      `Ketentuan struktur tiap scene:`,
      `- characters: 1-2 tokoh NPC original (jangan gunakan tokoh anime/game eksternal), isi id, name, role_id, dan look ('traveler'|'villager'|'elder'|'merchant').`,
      `- nodes: 10 hingga 14 node berurutan dengan id unik (mis. n1, n2, ...). Minimal ada 2 titik percabangan pilihan.`,
      `- Node awal boleh memakai speaker "Yura" sebagai pengantar singkat.`,
      `- Setiap node pilihan memiliki 2-3 choices dengan quality bernilai "best" | "ok" | "rude" | "wrong", feedback_id (alasan dalam bahasa Indonesia), affinityDelta (-2 s.d. +2), dan next yang merujuk id node yang valid.`,
      `- Node non-pilihan yang bukan penutup memakai next yang merujuk id node berikutnya. Node penutup (terminal) tidak boleh memiliki field next maupun choices.`,
      `- Semua field jp wajib natural dalam bahasa Jepang tingkat Irodori yang sesuai, furigana diisi bacaan hiragana/katakana penuh (tidak boleh kosong), romaji dan translation_id akurat.`,
      `- hyogenUnlocks: 2-4 ungkapan penting dari dialog beserta jp, furigana, romaji, meaning_id, dan usage_id.`,
      existingNote,
    ]
      .filter(Boolean)
      .join('\n');
  }

  const caseId = `d${paddedStep}-${String(startNum).padStart(2, '0')}`;
  const isMini = Boolean(params.mini);
  const existingNote =
    params.existingTitles && params.existingTitles.length > 0
      ? `Buat tema kasus yang berbeda dari kasus sebelumnya: ${params.existingTitles.join('; ')}.`
      : '';

  return [
    `Susun TEPAT 1 kasus misteri bacaan Jepang ('Naskah Kuno') dengan caseId="${caseId}", stepId=${params.stepId}, mini=${isMini}, materialIds dari [${materialList}] berdasarkan jenis teks/bacaan di PDF terlampir.`,
    `Tokoh penyelidik tetap adalah Sora Minato dan asistennya Pak Dedi (penjaga perpustakaan). Jangan jadikan Sora Minato atau Pak Dedi sebagai terduga pelaku (suspects). Semua tokoh lain, peristiwa, dan tempat 100% original.`,
    `setting harus salah satu dari: "penginapan" | "pasar_sungai" | "perpustakaan_tua" | "stasiun_kereta_uap" | "menara".`,
    isMini
      ? `Karena mini=true: buat TEPAT 1 dokumen pendek (2-5 kalimat array jp & array furigana yang panjangnya sama), 2-3 clues, 3 questions, dan 3 suspects.`
      : `Karena mini=false: buat 2 sampai 3 dokumen pendek (masing-masing array jp & array furigana dengan jumlah kalimat yang sama), 3-5 clues, 4 sampai 5 questions, dan 3 suspects.`,
    `Ketentuan ketat referensial:`,
    `- Setiap clue memiliki docId yang cocok dengan id dokumen di documents[] dan sentenceIndex 0-based yang berada dalam batas jumlah kalimat dokumen tersebut.`,
    `- Setiap question memiliki tepat 4 opsi di options[], field answer HARUS berupa indeks integer 0-based (0, 1, 2, atau 3) yang menunjuk opsi benar, clueIds[] hanya berisi id clue yang ada di clues[], dan explanation_id jelas.`,
    `- Setiap suspect memiliki profile_jp, profile_furigana (tidak boleh kosong), dan profile_id.`,
    `- solution.suspectId harus cocok dengan salah satu id di suspects[], solution.supportingClueIds berisi id clue yang ada, dan reasoning_id menjelaskan kesimpulan secara logis dalam bahasa Indonesia.`,
    existingNote,
  ]
    .filter(Boolean)
    .join('\n');
}

function getSchemaForPart(part: StudioPartType): Schema {
  if (part === 'kanji') return kanjiResponseSchema;
  if (part === 'kaiwa') return kaiwaResponseSchema;
  return dokkaiResponseSchema;
}

function unwrapItemsPayload(rawText: string): unknown[] {
  const parsed = JSON.parse(rawText) as unknown;
  if (Array.isArray(parsed)) return parsed;
  if (
    parsed &&
    typeof parsed === 'object' &&
    'items' in parsed &&
    Array.isArray((parsed as { items: unknown }).items)
  ) {
    return (parsed as { items: unknown[] }).items;
  }
  throw new Error('Keluaran JSON Gemini tidak memiliki array items.');
}

async function startServer(): Promise<void> {
  const app = express();

  app.get('/api/studio/status', (_req: Request, res: Response) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY?.trim());
    res.json({
      available: hasKey,
      model: CONTENT_MODEL,
    });
  });

  app.post(
    '/api/studio/prepare-file',
    verifyAdminRequest,
    express.raw({ type: 'application/pdf', limit: '60mb' }),
    async (req: Request, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Studio Konten hanya tersedia di AI Studio (kunci Gemini belum tersedia).' });
        return;
      }

      const rawHeaderName = req.headers['x-file-name'];
      const fileName =
        typeof rawHeaderName === 'string'
          ? decodeURIComponent(rawHeaderName)
          : 'materi.pdf';

      const bodyBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(req.body || '');

      if (bodyBuffer.byteLength === 0) {
        res.status(400).json({ error: `Berkas "${fileName}" kosong atau gagal dibaca.` });
        return;
      }

      if (bodyBuffer.byteLength > INLINE_THRESHOLD_BYTES) {
        const tempName = `yura-studio-${Date.now()}-${crypto.randomUUID()}.pdf`;
        const tempPath = path.join(os.tmpdir(), tempName);
        try {
          fs.writeFileSync(tempPath, bodyBuffer);
          const uploaded = await ai.files.upload({
            file: tempPath,
            config: {
              mimeType: 'application/pdf',
              displayName: fileName,
            },
          });

          let fileInfo = uploaded;
          let attempts = 0;
          while (fileInfo.state === 'PROCESSING' && attempts < 20 && fileInfo.name) {
            await new Promise((r) => setTimeout(r, 1500));
            fileInfo = await ai.files.get({ name: fileInfo.name });
            attempts += 1;
          }

          if (fileInfo.state === 'FAILED' || !fileInfo.uri) {
            throw new Error(`Unggahan Gemini Files API gagal untuk ${fileName}.`);
          }

          res.json({
            mode: 'fileUri',
            fileUri: fileInfo.uri,
            mimeType: 'application/pdf',
            size: bodyBuffer.byteLength,
            fileName,
          });
          return;
        } catch (error) {
          console.error('Gagal mengunggah PDF >15MB ke Gemini Files API:', error);
          const friendly = getFriendlyGeminiError(error);
          res.status(friendly.status).json({ error: friendly.message });
          return;
        } finally {
          if (fs.existsSync(tempPath)) {
            fs.unlinkSync(tempPath);
          }
        }
      }

      prunePdfCache();
      const cacheId = crypto.randomUUID();
      pdfBufferCache.set(cacheId, {
        buffer: bodyBuffer,
        fileName,
        createdAt: Date.now(),
      });

      res.json({
        mode: 'cache',
        cacheId,
        size: bodyBuffer.byteLength,
        fileName,
      });
    },
  );

  app.use('/api/studio', express.json({ limit: '25mb' }));

  app.post(
    '/api/studio/classify',
    verifyAdminRequest,
    async (req: Request, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Studio Konten hanya tersedia di AI Studio.' });
        return;
      }

      const { fileName, fileHandle } = req.body as {
        fileName?: string;
        fileHandle?: FileHandleInput;
      };

      if (!fileHandle) {
        res.status(400).json({ error: 'Referensi berkas PDF belum dikirim.' });
        return;
      }

      try {
        const resolved = resolveFilePart(fileHandle);
        const prompt = [
          `Nama berkas: "${fileName || resolved.fileName}".`,
          'Identifikasi apakah berkas PDF ini merupakan materi pelajaran Irodori bahasa Jepang (buku "A1", "A2-1", atau "A2-2") dan nomor pelajaran (Lesson / 課, angka 1 sampai 18) apa saja yang dibahas di dalamnya.',
          'Kembalikan JSON dengan field: book ("A1" | "A2-1" | "A2-2"), lessons (array bilangan bulat), dan confidence (0..1).',
        ].join('\n');

        const response = await ai.models.generateContent({
          model: CONTENT_MODEL,
          contents: {
            parts: [resolved.part, { text: prompt }],
          },
          config: {
            systemInstruction: STUDIO_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: classifySchema,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error('Gemini mengembalikan respons kosong saat mengenali PDF.');
        }

        const parsed = JSON.parse(rawText) as {
          book?: string;
          lessons?: unknown[];
          confidence?: number;
        };

        const book =
          parsed.book === 'A1' || parsed.book === 'A2-1' || parsed.book === 'A2-2'
            ? parsed.book
            : 'A1';
        const lessons = Array.isArray(parsed.lessons)
          ? parsed.lessons
              .map((n) => Math.floor(Number(n)))
              .filter((n) => Number.isInteger(n) && n >= 1 && n <= 18)
          : [];
        const confidence =
          typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
            ? Math.max(0, Math.min(1, parsed.confidence))
            : 0.5;

        res.json({ book, lessons: Array.from(new Set(lessons)), confidence });
      } catch (error) {
        if (error instanceof Error && error.name === 'CacheExpiredError') {
          res.status(410).json({ error: 'CACHE_EXPIRED' });
          return;
        }
        console.error('Gagal mengklasifikasikan PDF:', error);
        const friendly = getFriendlyGeminiError(error);
        res.status(friendly.status).json({ error: friendly.message });
      }
    },
  );

  app.post(
    '/api/studio/generate',
    verifyAdminRequest,
    async (req: Request, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Studio Konten hanya tersedia di AI Studio.' });
        return;
      }

      const {
        stepId,
        part,
        materials,
        files,
        targetMaterials,
        mini,
        startIndex,
        existingTitles,
      } = req.body as {
        stepId: number;
        part: StudioPartType;
        materials: string[];
        files: FileHandleInput[];
        targetMaterials?: string[];
        mini?: boolean;
        startIndex?: number;
        existingTitles?: string[];
      };

      if (
        !Number.isInteger(stepId) ||
        stepId < 2 ||
        stepId > 15 ||
        !['kanji', 'kaiwa', 'dokkai'].includes(part) ||
        !Array.isArray(files) ||
        files.length === 0
      ) {
        res.status(400).json({ error: 'Parameter pembuatan konten STEP tidak valid.' });
        return;
      }

      try {
        // Verifikasi terhadap curriculum.json bahwa STEP memang terdaftar
        const curriculum = loadCurriculumJson();
        const stepDef = curriculum.steps.find((s) => s.step === stepId);
        const allowedMaterials =
          Array.isArray(materials) && materials.length > 0
            ? materials
            : stepDef?.materials.map((m) => m.id) || [];

        const pdfParts = files.map((f) => resolveFilePart(f).part);
        const promptText = buildPartPrompt({
          stepId,
          part,
          materials: allowedMaterials,
          targetMaterials,
          mini,
          startIndex,
          existingTitles,
        });

        const response = await ai.models.generateContent({
          model: CONTENT_MODEL,
          contents: {
            parts: [...pdfParts, { text: promptText }],
          },
          config: {
            systemInstruction: STUDIO_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: getSchemaForPart(part),
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          },
        });

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error(`Gemini mengembalikan respons kosong untuk bagian ${part}.`);
        }

        const items = unwrapItemsPayload(rawText);
        res.json({ items });
      } catch (error) {
        if (error instanceof Error && error.name === 'CacheExpiredError') {
          res.status(410).json({ error: 'CACHE_EXPIRED' });
          return;
        }
        console.error(`Gagal menghasilkan konten ${part} STEP ${stepId}:`, error);
        const friendly = getFriendlyGeminiError(error);
        res.status(friendly.status).json({ error: friendly.message });
      }
    },
  );

  app.post(
    '/api/studio/repair',
    verifyAdminRequest,
    async (req: Request, res: Response) => {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({ error: 'Studio Konten hanya tersedia di AI Studio.' });
        return;
      }

      const { stepId, part, materials, brokenJson, errors } = req.body as {
        stepId: number;
        part: StudioPartType;
        materials: string[];
        brokenJson: unknown;
        errors: string[];
      };

      if (
        !Number.isInteger(stepId) ||
        stepId < 2 ||
        stepId > 15 ||
        !['kanji', 'kaiwa', 'dokkai'].includes(part) ||
        !Array.isArray(errors)
      ) {
        res.status(400).json({ error: 'Parameter perbaikan konten tidak valid.' });
        return;
      }

      try {
        const promptText = [
          `Perbaiki JSON konten "${part}" untuk STEP ${stepId} (materialIds yang diizinkan: [${materials.join(', ')}] atau "BASIC") agar lolos seluruh validasi di bawah ini tanpa menghapus isi belajar yang sudah baik.`,
          '',
          'Daftar kesalahan validasi yang HARUS diperbaiki:',
          ...errors.map((e, i) => `${i + 1}. ${e}`),
          '',
          'JSON yang perlu diperbaiki:',
          JSON.stringify({ items: brokenJson }),
        ].join('\n');

        const response = await ai.models.generateContent({
          model: CONTENT_MODEL,
          contents: promptText,
          config: {
            systemInstruction: STUDIO_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: getSchemaForPart(part),
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          },
        });

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error('Gemini mengembalikan respons kosong saat memperbaiki JSON.');
        }

        const items = unwrapItemsPayload(rawText);
        res.json({ items });
      } catch (error) {
        console.error(`Gagal memperbaiki JSON ${part} STEP ${stepId}:`, error);
        const friendly = getFriendlyGeminiError(error);
        res.status(friendly.status).json({ error: friendly.message });
      }
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan pada http://0.0.0.0:${PORT}`);
  });
}

void startServer();
