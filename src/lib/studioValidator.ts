import type {
  DokkaiDocumentType,
  DokkaiSettingId,
  KaiwaChoiceQuality,
} from '../types/app';

export type StudioPartType = 'kanji' | 'kaiwa' | 'dokkai';

export interface StudioKanjiItem {
  id: string;
  kanji: string;
  onyomi: string[];
  kunyomi: string[];
  meaning_id: string;
  stepId: number;
  materialIds: string[];
  examples: Array<{
    jp: string;
    furigana: string;
    meaning_id: string;
  }>;
  distractors: string[];
  needs_review?: boolean;
}

export interface StudioKaiwaScene {
  sceneId: string;
  stepId: number;
  materialIds: string[];
  title_id: string;
  setting: string;
  characters: Array<{
    id: string;
    name: string;
    role_id: string;
    look?: 'traveler' | 'villager' | 'elder' | 'merchant';
  }>;
  nodes: Array<{
    id: string;
    speaker: string;
    speakerId?: string;
    expression?: 'netral' | 'senang' | 'bingung';
    jp: string;
    furigana: string;
    romaji: string;
    translation_id: string;
    next?: string;
    choices?: Array<{
      jp: string;
      furigana: string;
      romaji?: string;
      translation_id: string;
      quality: KaiwaChoiceQuality;
      feedback_id: string;
      next: string;
      affinityDelta: number;
    }>;
  }>;
  hyogenUnlocks: Array<{
    jp: string;
    furigana: string;
    romaji?: string;
    meaning_id: string;
    usage_id: string;
  }>;
  needs_review?: boolean;
}

export interface StudioDokkaiCase {
  caseId: string;
  stepId: number;
  materialIds: string[];
  title_id: string;
  intro_id: string;
  setting: DokkaiSettingId;
  mini: boolean;
  documents: Array<{
    id: string;
    title_id?: string;
    type: DokkaiDocumentType;
    jp: string[] | string;
    furigana: string[] | string;
  }>;
  clues: Array<{
    id: string;
    docId: string;
    sentenceIndex: number;
    explanation_id: string;
  }>;
  questions: Array<{
    id: string;
    prompt_id: string;
    options: string[];
    answer: number;
    clueIds: string[];
    explanation_id: string;
  }>;
  suspects: Array<{
    id: string;
    name: string;
    profile_jp: string;
    profile_furigana: string;
    profile_id?: string;
  }>;
  solution: {
    suspectId: string;
    supportingClueIds?: string[];
    reasoning_id: string;
  };
  needs_review?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const VALID_KAIWA_QUALITIES = new Set<string>(['best', 'ok', 'rude', 'wrong']);
const VALID_DOKKAI_DOC_TYPES = new Set<string>([
  'notice',
  'email',
  'schedule',
  'sign',
  'story',
]);

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function splitSentencesForCount(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((s) => String(s).trim()).filter((s) => s.length > 0);
  }
  if (typeof val === 'string') {
    const norm = val.replace(/\r\n/g, '\n').trim();
    if (!norm) return [];
    if (norm.includes('\n')) {
      return norm
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    }
    return (norm.match(/[^。！？]+[。！？]?/g) || [norm])
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [];
}

function validateCommonHeader(
  item: Record<string, unknown>,
  label: string,
  expectedStepId: number,
  validMaterialIds: Set<string>,
  errors: string[],
): void {
  const stepVal = item.stepId;
  if (
    typeof stepVal !== 'number' ||
    !Number.isInteger(stepVal) ||
    stepVal < 2 ||
    stepVal > 15
  ) {
    errors.push(`${label}: stepId harus bilangan bulat 2-15.`);
  } else if (stepVal !== expectedStepId) {
    errors.push(`${label}: stepId (${stepVal}) tidak cocok dengan STEP ${expectedStepId}.`);
  }

  if (!Array.isArray(item.materialIds) || item.materialIds.length === 0) {
    errors.push(`${label}: materialIds harus berisi minimal 1 ID materi.`);
  } else {
    for (const mat of item.materialIds) {
      if (typeof mat !== 'string' || (!validMaterialIds.has(mat) && mat !== 'BASIC')) {
        errors.push(
          `${label}: materialId "${String(mat)}" tidak terdaftar di curriculum.json.`,
        );
      }
    }
  }
}

export function validateKanjiItems(
  items: unknown,
  expectedStepId: number,
  validMaterialIds: Set<string>,
): ValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(items) || items.length === 0) {
    return { valid: false, errors: ['Daftar kanji tidak boleh kosong dan harus berupa array.'] };
  }

  const seenIds = new Set<string>();

  items.forEach((raw, idx) => {
    const label = `Kanji[${idx}]`;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${label}: item harus berupa objek.`);
      return;
    }
    const item = raw as Record<string, unknown>;

    if (!isNonEmptyString(item.id)) {
      errors.push(`${label}: id tidak boleh kosong.`);
    } else if (seenIds.has(item.id)) {
      errors.push(`${label}: id "${item.id}" duplikat.`);
    } else {
      seenIds.add(item.id);
    }

    if (!isNonEmptyString(item.kanji)) {
      errors.push(`${label}: kanji tidak boleh kosong.`);
    }
    if (!isNonEmptyString(item.meaning_id)) {
      errors.push(`${label}: meaning_id tidak boleh kosong.`);
    }

    const onLen = Array.isArray(item.onyomi) ? item.onyomi.filter(isNonEmptyString).length : 0;
    const kunLen = Array.isArray(item.kunyomi) ? item.kunyomi.filter(isNonEmptyString).length : 0;
    if (onLen + kunLen === 0) {
      errors.push(`${label}: minimal harus ada 1 bacaan pada onyomi atau kunyomi.`);
    }

    validateCommonHeader(item, label, expectedStepId, validMaterialIds, errors);

    if (!Array.isArray(item.examples) || item.examples.length < 2) {
      errors.push(`${label}: examples wajib berisi minimal 2 contoh kata.`);
    } else {
      item.examples.forEach((ex, exIdx) => {
        if (!ex || typeof ex !== 'object') {
          errors.push(`${label}.examples[${exIdx}]: harus objek.`);
          return;
        }
        const exObj = ex as Record<string, unknown>;
        if (!isNonEmptyString(exObj.jp)) {
          errors.push(`${label}.examples[${exIdx}]: jp tidak boleh kosong.`);
        }
        if (!isNonEmptyString(exObj.furigana)) {
          errors.push(`${label}.examples[${exIdx}]: furigana tidak boleh kosong.`);
        }
        if (!isNonEmptyString(exObj.meaning_id)) {
          errors.push(`${label}.examples[${exIdx}]: meaning_id tidak boleh kosong.`);
        }
      });
    }

    if (!Array.isArray(item.distractors) || item.distractors.length < 3 || item.distractors.length > 5) {
      errors.push(`${label}: distractors harus berisi 3 hingga 5 pengecoh.`);
    } else if (item.distractors.some((d) => !isNonEmptyString(d))) {
      errors.push(`${label}: setiap item distractors harus berupa teks tidak kosong.`);
    }
  });

  return { valid: errors.length === 0, errors };
}

export function validateKaiwaScenes(
  items: unknown,
  expectedStepId: number,
  validMaterialIds: Set<string>,
): ValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(items) || items.length === 0) {
    return { valid: false, errors: ['Daftar scene kaiwa tidak boleh kosong dan harus berupa array.'] };
  }

  const seenSceneIds = new Set<string>();

  items.forEach((raw, idx) => {
    const label = `Kaiwa[${idx}]`;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${label}: scene harus berupa objek.`);
      return;
    }
    const scene = raw as Record<string, unknown>;

    if (!isNonEmptyString(scene.sceneId)) {
      errors.push(`${label}: sceneId tidak boleh kosong.`);
    } else if (seenSceneIds.has(scene.sceneId)) {
      errors.push(`${label}: sceneId "${scene.sceneId}" duplikat.`);
    } else {
      seenSceneIds.add(scene.sceneId);
    }

    if (!isNonEmptyString(scene.title_id)) {
      errors.push(`${label}: title_id tidak boleh kosong.`);
    }
    if (!isNonEmptyString(scene.setting)) {
      errors.push(`${label}: setting tidak boleh kosong.`);
    }

    validateCommonHeader(scene, label, expectedStepId, validMaterialIds, errors);

    if (!Array.isArray(scene.characters) || scene.characters.length === 0) {
      errors.push(`${label}: characters minimal harus ada 1 tokoh.`);
    }

    if (!Array.isArray(scene.nodes) || scene.nodes.length < 4) {
      errors.push(`${label}: nodes minimal harus berisi 4 node.`);
    } else {
      const nodeIds = new Set<string>();
      scene.nodes.forEach((nRaw, nIdx) => {
        if (!nRaw || typeof nRaw !== 'object') {
          errors.push(`${label}.nodes[${nIdx}]: harus objek.`);
          return;
        }
        const n = nRaw as Record<string, unknown>;
        if (!isNonEmptyString(n.id)) {
          errors.push(`${label}.nodes[${nIdx}]: id tidak boleh kosong.`);
        } else if (nodeIds.has(n.id)) {
          errors.push(`${label}.nodes[${nIdx}]: node id "${n.id}" duplikat.`);
        } else {
          nodeIds.add(n.id);
        }
      });

      let branchNodeCount = 0;
      let hasTerminalNode = false;

      scene.nodes.forEach((nRaw, nIdx) => {
        if (!nRaw || typeof nRaw !== 'object') return;
        const n = nRaw as Record<string, unknown>;
        const nLabel = `${label}.nodes[${nIdx}](${String(n.id || '?')})`;

        if (!isNonEmptyString(n.speaker)) {
          errors.push(`${nLabel}: speaker tidak boleh kosong.`);
        }
        if (!isNonEmptyString(n.jp)) {
          errors.push(`${nLabel}: jp tidak boleh kosong.`);
        }
        if (!isNonEmptyString(n.furigana)) {
          errors.push(`${nLabel}: furigana tidak boleh kosong.`);
        }
        if (!isNonEmptyString(n.translation_id)) {
          errors.push(`${nLabel}: translation_id tidak boleh kosong.`);
        }

        const hasChoices = Array.isArray(n.choices) && n.choices.length > 0;
        const hasNext = isNonEmptyString(n.next);

        if (!hasChoices && !hasNext) {
          hasTerminalNode = true;
        }

        if (hasNext && !nodeIds.has(n.next as string)) {
          errors.push(`${nLabel}: next "${String(n.next)}" tidak mengarah ke node yang ada.`);
        }

        if (hasChoices) {
          branchNodeCount += 1;
          const choices = n.choices as unknown[];
          if (choices.length < 2 || choices.length > 3) {
            errors.push(`${nLabel}: choices harus berjumlah 2-3 opsi.`);
          }
          choices.forEach((cRaw, cIdx) => {
            if (!cRaw || typeof cRaw !== 'object') {
              errors.push(`${nLabel}.choices[${cIdx}]: harus objek.`);
              return;
            }
            const c = cRaw as Record<string, unknown>;
            if (!isNonEmptyString(c.jp)) {
              errors.push(`${nLabel}.choices[${cIdx}]: jp tidak boleh kosong.`);
            }
            if (!isNonEmptyString(c.furigana)) {
              errors.push(`${nLabel}.choices[${cIdx}]: furigana tidak boleh kosong.`);
            }
            if (!isNonEmptyString(c.translation_id)) {
              errors.push(`${nLabel}.choices[${cIdx}]: translation_id tidak boleh kosong.`);
            }
            if (!isNonEmptyString(c.quality) || !VALID_KAIWA_QUALITIES.has(c.quality)) {
              errors.push(
                `${nLabel}.choices[${cIdx}]: quality "${String(c.quality)}" harus best|ok|rude|wrong.`,
              );
            }
            if (!isNonEmptyString(c.feedback_id)) {
              errors.push(`${nLabel}.choices[${cIdx}]: feedback_id tidak boleh kosong.`);
            }
            if (!isNonEmptyString(c.next) || !nodeIds.has(c.next)) {
              errors.push(
                `${nLabel}.choices[${cIdx}]: next "${String(c.next)}" tidak mengarah ke node yang ada.`,
              );
            }
            if (typeof c.affinityDelta !== 'number' || !Number.isFinite(c.affinityDelta)) {
              errors.push(`${nLabel}.choices[${cIdx}]: affinityDelta harus berupa angka.`);
            }
          });
        }
      });

      if (branchNodeCount < 2) {
        errors.push(`${label}: minimal harus ada 2 titik percabangan (node dengan choices).`);
      }
      if (!hasTerminalNode) {
        errors.push(`${label}: harus ada minimal 1 node akhir tanpa choices dan tanpa next.`);
      }
    }

    if (!Array.isArray(scene.hyogenUnlocks) || scene.hyogenUnlocks.length === 0) {
      errors.push(`${label}: hyogenUnlocks minimal harus berisi 1 ungkapan.`);
    } else {
      scene.hyogenUnlocks.forEach((hRaw, hIdx) => {
        if (!hRaw || typeof hRaw !== 'object') {
          errors.push(`${label}.hyogenUnlocks[${hIdx}]: harus objek.`);
          return;
        }
        const h = hRaw as Record<string, unknown>;
        if (!isNonEmptyString(h.jp)) {
          errors.push(`${label}.hyogenUnlocks[${hIdx}]: jp tidak boleh kosong.`);
        }
        if (!isNonEmptyString(h.furigana)) {
          errors.push(`${label}.hyogenUnlocks[${hIdx}]: furigana tidak boleh kosong.`);
        }
        if (!isNonEmptyString(h.meaning_id)) {
          errors.push(`${label}.hyogenUnlocks[${hIdx}]: meaning_id tidak boleh kosong.`);
        }
        if (!isNonEmptyString(h.usage_id)) {
          errors.push(`${label}.hyogenUnlocks[${hIdx}]: usage_id tidak boleh kosong.`);
        }
      });
    }
  });

  return { valid: errors.length === 0, errors };
}

export function validateDokkaiCases(
  items: unknown,
  expectedStepId: number,
  validMaterialIds: Set<string>,
): ValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(items) || items.length === 0) {
    return { valid: false, errors: ['Daftar kasus dokkai tidak boleh kosong dan harus berupa array.'] };
  }

  const seenCaseIds = new Set<string>();

  items.forEach((raw, idx) => {
    const label = `Dokkai[${idx}]`;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${label}: kasus harus berupa objek.`);
      return;
    }
    const c = raw as Record<string, unknown>;

    if (!isNonEmptyString(c.caseId)) {
      errors.push(`${label}: caseId tidak boleh kosong.`);
    } else if (seenCaseIds.has(c.caseId)) {
      errors.push(`${label}: caseId "${c.caseId}" duplikat.`);
    } else {
      seenCaseIds.add(c.caseId);
    }

    if (!isNonEmptyString(c.title_id)) {
      errors.push(`${label}: title_id tidak boleh kosong.`);
    }
    if (typeof c.mini !== 'boolean') {
      errors.push(`${label}: mini harus boolean.`);
    }

    validateCommonHeader(c, label, expectedStepId, validMaterialIds, errors);

    const docSentenceCount = new Map<string, number>();
    if (!Array.isArray(c.documents) || c.documents.length === 0) {
      errors.push(`${label}: documents minimal berisi 1 dokumen.`);
    } else {
      c.documents.forEach((dRaw, dIdx) => {
        if (!dRaw || typeof dRaw !== 'object') {
          errors.push(`${label}.documents[${dIdx}]: harus objek.`);
          return;
        }
        const doc = dRaw as Record<string, unknown>;
        if (!isNonEmptyString(doc.id)) {
          errors.push(`${label}.documents[${dIdx}]: id tidak boleh kosong.`);
          return;
        }
        if (docSentenceCount.has(doc.id)) {
          errors.push(`${label}.documents[${dIdx}]: id dokumen "${doc.id}" duplikat.`);
        }
        if (!isNonEmptyString(doc.type) || !VALID_DOKKAI_DOC_TYPES.has(doc.type)) {
          errors.push(
            `${label}.documents[${dIdx}]: type harus notice|email|schedule|sign|story.`,
          );
        }
        const jpSentences = splitSentencesForCount(doc.jp);
        const furiSentences = splitSentencesForCount(doc.furigana);
        if (jpSentences.length === 0) {
          errors.push(`${label}.documents[${dIdx}]: jp tidak boleh kosong.`);
        }
        if (furiSentences.length === 0) {
          errors.push(`${label}.documents[${dIdx}]: furigana tidak boleh kosong.`);
        }
        if (jpSentences.length !== furiSentences.length) {
          errors.push(
            `${label}.documents[${dIdx}]: jumlah kalimat furigana (${furiSentences.length}) harus sama dengan jp (${jpSentences.length}).`,
          );
        }
        docSentenceCount.set(doc.id, jpSentences.length);
      });
    }

    const clueIds = new Set<string>();
    if (!Array.isArray(c.clues) || c.clues.length === 0) {
      errors.push(`${label}: clues minimal berisi 1 petunjuk.`);
    } else {
      c.clues.forEach((clRaw, clIdx) => {
        if (!clRaw || typeof clRaw !== 'object') {
          errors.push(`${label}.clues[${clIdx}]: harus objek.`);
          return;
        }
        const cl = clRaw as Record<string, unknown>;
        if (!isNonEmptyString(cl.id)) {
          errors.push(`${label}.clues[${clIdx}]: id tidak boleh kosong.`);
        } else if (clueIds.has(cl.id)) {
          errors.push(`${label}.clues[${clIdx}]: id petunjuk "${cl.id}" duplikat.`);
        } else {
          clueIds.add(cl.id);
        }

        if (!isNonEmptyString(cl.docId) || !docSentenceCount.has(cl.docId)) {
          errors.push(
            `${label}.clues[${clIdx}]: docId "${String(cl.docId)}" tidak mengarah ke dokumen yang ada.`,
          );
        } else {
          const maxLen = docSentenceCount.get(cl.docId) ?? 0;
          if (
            typeof cl.sentenceIndex !== 'number' ||
            !Number.isInteger(cl.sentenceIndex) ||
            cl.sentenceIndex < 0 ||
            cl.sentenceIndex >= maxLen
          ) {
            errors.push(
              `${label}.clues[${clIdx}]: sentenceIndex (${String(cl.sentenceIndex)}) di luar rentang kalimat dokumen "${cl.docId}" (0..${Math.max(0, maxLen - 1)}).`,
            );
          }
        }

        if (!isNonEmptyString(cl.explanation_id)) {
          errors.push(`${label}.clues[${clIdx}]: explanation_id tidak boleh kosong.`);
        }
      });
    }

    const questionIds = new Set<string>();
    if (!Array.isArray(c.questions) || c.questions.length === 0) {
      errors.push(`${label}: questions minimal berisi 1 pertanyaan.`);
    } else {
      c.questions.forEach((qRaw, qIdx) => {
        if (!qRaw || typeof qRaw !== 'object') {
          errors.push(`${label}.questions[${qIdx}]: harus objek.`);
          return;
        }
        const q = qRaw as Record<string, unknown>;
        if (!isNonEmptyString(q.id)) {
          errors.push(`${label}.questions[${qIdx}]: id tidak boleh kosong.`);
        } else if (questionIds.has(q.id)) {
          errors.push(`${label}.questions[${qIdx}]: id pertanyaan "${q.id}" duplikat.`);
        } else {
          questionIds.add(q.id);
        }

        if (!isNonEmptyString(q.prompt_id)) {
          errors.push(`${label}.questions[${qIdx}]: prompt_id tidak boleh kosong.`);
        }
        if (!Array.isArray(q.options) || q.options.length < 2) {
          errors.push(`${label}.questions[${qIdx}]: options minimal berisi 2 opsi (ideal 4 opsi).`);
        } else {
          const seenOptions = new Set<string>();
          q.options.forEach((opt, optIdx) => {
            if (!isNonEmptyString(opt)) {
              errors.push(`${label}.questions[${qIdx}].options[${optIdx}]: opsi tidak boleh kosong.`);
            } else {
              const normOpt = opt.trim();
              if (seenOptions.has(normOpt)) {
                errors.push(`${label}.questions[${qIdx}].options[${optIdx}]: opsi "${normOpt}" duplikat.`);
              } else {
                seenOptions.add(normOpt);
              }
            }
          });
          if (
            typeof q.answer !== 'number' ||
            !Number.isInteger(q.answer) ||
            q.answer < 0 ||
            q.answer >= q.options.length
          ) {
            errors.push(
              `${label}.questions[${qIdx}]: answer (${String(q.answer)}) harus indeks integer 0..${q.options.length - 1}.`,
            );
          }
        }

        if (!Array.isArray(q.clueIds) || q.clueIds.length === 0) {
          errors.push(`${label}.questions[${qIdx}]: clueIds minimal merujuk 1 clue.`);
        } else {
          for (const cid of q.clueIds) {
            if (typeof cid !== 'string' || !clueIds.has(cid)) {
              errors.push(
                `${label}.questions[${qIdx}]: clueId "${String(cid)}" tidak ditemukan pada clues[].`,
              );
            }
          }
        }

        if (!isNonEmptyString(q.explanation_id)) {
          errors.push(`${label}.questions[${qIdx}]: explanation_id tidak boleh kosong.`);
        }
      });
    }

    const suspectIds = new Set<string>();
    if (!Array.isArray(c.suspects) || c.suspects.length < 2) {
      errors.push(`${label}: suspects minimal berisi 2 terduga pelaku.`);
    } else {
      c.suspects.forEach((sRaw, sIdx) => {
        if (!sRaw || typeof sRaw !== 'object') {
          errors.push(`${label}.suspects[${sIdx}]: harus objek.`);
          return;
        }
        const s = sRaw as Record<string, unknown>;
        if (!isNonEmptyString(s.id)) {
          errors.push(`${label}.suspects[${sIdx}]: id tidak boleh kosong.`);
        } else if (suspectIds.has(s.id)) {
          errors.push(`${label}.suspects[${sIdx}]: id terduga "${s.id}" duplikat.`);
        } else {
          suspectIds.add(s.id);
        }

        if (!isNonEmptyString(s.name)) {
          errors.push(`${label}.suspects[${sIdx}]: name tidak boleh kosong.`);
        } else if (/sora\s*minato|pak\s*dedi|\bdedi\b/i.test(s.name)) {
          errors.push(`${label}.suspects[${sIdx}]: tokoh penyelidik tetap tidak boleh dijadikan pelaku.`);
        }

        if (!isNonEmptyString(s.profile_jp)) {
          errors.push(`${label}.suspects[${sIdx}]: profile_jp tidak boleh kosong.`);
        }
        if (!isNonEmptyString(s.profile_furigana)) {
          errors.push(`${label}.suspects[${sIdx}]: profile_furigana tidak boleh kosong.`);
        }
      });
    }

    if (!c.solution || typeof c.solution !== 'object') {
      errors.push(`${label}: solution wajib diisi.`);
    } else {
      const sol = c.solution as Record<string, unknown>;
      if (!isNonEmptyString(sol.suspectId) || !suspectIds.has(sol.suspectId)) {
        errors.push(
          `${label}.solution: suspectId "${String(sol.suspectId)}" tidak mengarah ke suspects[].`,
        );
      }
      if (!isNonEmptyString(sol.reasoning_id)) {
        errors.push(`${label}.solution: reasoning_id tidak boleh kosong.`);
      }
      if (Array.isArray(sol.supportingClueIds)) {
        for (const cid of sol.supportingClueIds) {
          if (typeof cid !== 'string' || !clueIds.has(cid)) {
            errors.push(
              `${label}.solution: supportingClueId "${String(cid)}" tidak ditemukan pada clues[].`,
            );
          }
        }
      }
    }
  });

  return { valid: errors.length === 0, errors };
}

export function validatePartItems(
  part: StudioPartType,
  items: unknown,
  stepId: number,
  validMaterialIds: Set<string>,
): ValidationResult {
  if (part === 'kanji') {
    return validateKanjiItems(items, stepId, validMaterialIds);
  }
  if (part === 'kaiwa') {
    return validateKaiwaScenes(items, stepId, validMaterialIds);
  }
  return validateDokkaiCases(items, stepId, validMaterialIds);
}

export function countNeedsReviewItems(items: unknown[]): number {
  return items.filter(
    (item) =>
      Boolean(item) &&
      typeof item === 'object' &&
      (item as { needs_review?: unknown }).needs_review === true,
  ).length;
}
