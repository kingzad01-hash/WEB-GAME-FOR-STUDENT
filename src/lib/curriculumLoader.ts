import type { MaterialRef } from '../types/app';

export interface CurriculumStepMapping {
  step: number;
  materials: MaterialRef[];
}

export interface ProjectCurriculumData {
  format?: string;
  steps: CurriculumStepMapping[];
  note?: string;
}

const CURRICULUM_JSON_URL = '/assets/aistudio/curriculum__1__a9e7ab37.json';

let cachedCurriculum: ProjectCurriculumData | null = null;

/**
 * Memuat pemetaan STEP 2-15 <-> materialId secara dinamis dari curriculum.json milik proyek.
 */
export async function loadProjectCurriculum(): Promise<ProjectCurriculumData> {
  if (cachedCurriculum) {
    return cachedCurriculum;
  }

  const response = await fetch(CURRICULUM_JSON_URL);
  if (!response.ok) {
    throw new Error(`Gagal memuat curriculum.json (${response.status}).`);
  }

  const data = (await response.json()) as ProjectCurriculumData;
  if (!data || !Array.isArray(data.steps)) {
    throw new Error('Format curriculum.json tidak valid.');
  }

  cachedCurriculum = data;
  return data;
}

export function buildMaterialLookup(curriculum: ProjectCurriculumData): {
  validMaterialIds: Set<string>;
  materialToSteps: Map<string, number[]>;
  stepToMaterials: Map<number, string[]>;
} {
  const validMaterialIds = new Set<string>();
  const materialToSteps = new Map<string, number[]>();
  const stepToMaterials = new Map<number, string[]>();

  for (const entry of curriculum.steps) {
    const stepNum = Math.floor(Number(entry.step));
    if (stepNum < 2 || stepNum > 15) continue;

    const matIds: string[] = [];
    for (const mat of entry.materials || []) {
      if (!mat?.id) continue;
      validMaterialIds.add(mat.id);
      matIds.push(mat.id);
      const list = materialToSteps.get(mat.id) ?? [];
      if (!list.includes(stepNum)) {
        list.push(stepNum);
      }
      materialToSteps.set(mat.id, list);
    }

    stepToMaterials.set(stepNum, matIds);
  }

  return { validMaterialIds, materialToSteps, stepToMaterials };
}

export function formatIrodoriMaterialId(
  book: 'A1' | 'A2-1' | 'A2-2',
  lesson: number,
): string {
  return `${book}-${Math.floor(lesson)}`;
}
