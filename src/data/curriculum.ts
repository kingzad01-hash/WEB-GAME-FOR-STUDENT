import type { RegionDefinition, StepCurriculum } from '../types/app';

export const ASSETS = {
  campfirePanorama: '/src/assets/images/campfire_panorama_1796961537880.jpg',
} as const;

export const REGIONS: RegionDefinition[] = [
  {
    id: 'desa_awal',
    name: 'Desa Awal',
    steps: [2],
    atmosphere: 'Sapaan pertama, angka, dan keseharian hangat di tepi perkemahan.',
    accentColor: '#8FB996',
  },
  {
    id: 'hutan_embun',
    name: 'Hutan Embun',
    steps: [3, 4],
    atmosphere: 'Jalan setapak berkabut tentang waktu, makanan, dan tempat tinggal.',
    accentColor: '#76A68D',
  },
  {
    id: 'kota_sungai',
    name: 'Kota Sungai',
    steps: [5, 6],
    atmosphere: 'Dermaga ramai untuk belajar kegiatan, hobi, dan berbelanja.',
    accentColor: '#9DB4C0',
  },
  {
    id: 'pegunungan_salju',
    name: 'Pegunungan Salju',
    steps: [7, 8, 9],
    atmosphere: 'Jalur tinggi yang tenang tentang musim, kota, dan pengalaman baru.',
    accentColor: '#7E9FB0',
  },
  {
    id: 'dataran_reruntuhan',
    name: 'Dataran Reruntuhan',
    steps: [10, 11, 12],
    atmosphere: 'Batu prasasti tua mengenai rencana, kesehatan, dan tradisi.',
    accentColor: '#D4B15C',
  },
  {
    id: 'menara_langit',
    name: 'Menara Langit',
    steps: [13, 14, 15],
    atmosphere: 'Puncak berangin tempat seluruh ingatan kata kembali utuh.',
    accentColor: '#D99E9E',
  },
];

/**
 * Kurikulum resmi 14 STEP bernomor 2-15 (tanpa STEP 1) sesuai curriculum.json.
 */
export const CURRICULUM_STEPS: StepCurriculum[] = [
  {
    step: 2,
    regionId: 'desa_awal',
    title: 'Perkenalan & Keluarga',
    subtitle: 'Salam sehari-hari, memperkenalkan diri, dan bercerita tentang keluarga.',
    materials: [
      { id: 'A1-3', book: 'A1', lesson: 3 },
      { id: 'A1-4', book: 'A1', lesson: 4 },
      { id: 'A1-7', book: 'A1', lesson: 7 },
    ],
  },
  {
    step: 3,
    regionId: 'hutan_embun',
    title: 'Jam, Jadwal & Ruangan',
    subtitle: 'Menyebut waktu kegiatan, mengunjungi rumah, dan benda di sekitar.',
    materials: [
      { id: 'A1-8', book: 'A1', lesson: 8 },
      { id: 'A1-9', book: 'A1', lesson: 9 },
      { id: 'A1-10', book: 'A1', lesson: 10 },
    ],
  },
  {
    step: 4,
    regionId: 'hutan_embun',
    title: 'Hidangan & Hari Libur',
    subtitle: 'Makanan kesukaan, kebiasaan makan, serta cerita hari libur.',
    materials: [
      { id: 'A1-5', book: 'A1', lesson: 5 },
      { id: 'A1-11', book: 'A1', lesson: 11 },
      { id: 'A1-12', book: 'A1', lesson: 12 },
    ],
  },
  {
    step: 5,
    regionId: 'kota_sungai',
    title: 'Memesan & Kehidupan Kota',
    subtitle: 'Memesan makanan di kedai, berbelanja, dan berjalan-jalan di kota.',
    materials: [
      { id: 'A1-6', book: 'A1', lesson: 6 },
      { id: 'A1-15', book: 'A1', lesson: 15 },
      { id: 'A1-16', book: 'A1', lesson: 16 },
    ],
  },
  {
    step: 6,
    regionId: 'kota_sungai',
    title: 'Perjalanan & Kenangan',
    subtitle: 'Arah transportasi, acara akhir pekan, dan rencana masa depan.',
    materials: [
      { id: 'A1-13', book: 'A1', lesson: 13 },
      { id: 'A1-14', book: 'A1', lesson: 14 },
      { id: 'A1-17', book: 'A1', lesson: 17 },
      { id: 'A1-18', book: 'A1', lesson: 18 },
    ],
  },
  {
    step: 7,
    regionId: 'pegunungan_salju',
    title: 'Musim & Kota Baru',
    subtitle: 'Mengenal perubahan cuaca, hobi, dan tempat tinggal di wilayah baru.',
    materials: [
      { id: 'A2-1-1', book: 'A2-1', lesson: 1 },
      { id: 'A2-1-2', book: 'A2-1', lesson: 2 },
      { id: 'A2-1-3', book: 'A2-1', lesson: 3 },
      { id: 'A2-1-4', book: 'A2-1', lesson: 4 },
    ],
  },
  {
    step: 8,
    regionId: 'pegunungan_salju',
    title: 'Bahasa, Pertemuan & Pesan',
    subtitle: 'Belajar bahasa asing, makan bersama, dan janji kunjungan.',
    materials: [
      { id: 'A2-1-5', book: 'A2-1', lesson: 5 },
      { id: 'A2-1-6', book: 'A2-1', lesson: 6 },
      { id: 'A2-1-7', book: 'A2-1', lesson: 7 },
      { id: 'A2-1-8', book: 'A2-1', lesson: 8 },
    ],
  },
  {
    step: 9,
    regionId: 'pegunungan_salju',
    title: 'Belanja & Rumah Tangga',
    subtitle: 'Memilih barang, memilah sampah, dan percakapan di toko.',
    materials: [
      { id: 'A2-1-11', book: 'A2-1', lesson: 11 },
      { id: 'A2-1-12', book: 'A2-1', lesson: 12 },
      { id: 'A2-2-3', book: 'A2-2', lesson: 3 },
      { id: 'A2-2-4', book: 'A2-2', lesson: 4 },
    ],
  },
  {
    step: 10,
    regionId: 'dataran_reruntuhan',
    title: 'Festival & Pesta Desa',
    subtitle: 'Bercerita tentang perayaan daerah dan acara musiman.',
    materials: [
      { id: 'A2-2-5', book: 'A2-2', lesson: 5 },
      { id: 'A2-2-6', book: 'A2-2', lesson: 6 },
    ],
  },
  {
    step: 11,
    regionId: 'dataran_reruntuhan',
    title: 'Peraturan, Kesibukan & Keramahan',
    subtitle: 'Aturan tempat umum, membantu rekan kerja, dan kunjungan ramah.',
    materials: [
      { id: 'A2-2-1', book: 'A2-2', lesson: 1 },
      { id: 'A2-2-2', book: 'A2-2', lesson: 2 },
      { id: 'A2-1-13', book: 'A2-1', lesson: 13 },
      { id: 'A2-1-14', book: 'A2-1', lesson: 14 },
      { id: 'A2-1-17', book: 'A2-1', lesson: 17 },
      { id: 'A2-1-18', book: 'A2-1', lesson: 18 },
    ],
  },
  {
    step: 12,
    regionId: 'dataran_reruntuhan',
    title: 'Benda Hilang & Cuaca Tak Terduga',
    subtitle: 'Melaporkan barang tertinggal, perbaikan, dan kesiapsiagaan.',
    materials: [
      { id: 'A2-2-7', book: 'A2-2', lesson: 7 },
      { id: 'A2-2-8', book: 'A2-2', lesson: 8 },
      { id: 'A2-2-9', book: 'A2-2', lesson: 9 },
      { id: 'A2-2-10', book: 'A2-2', lesson: 10 },
    ],
  },
  {
    step: 13,
    regionId: 'menara_langit',
    title: 'Kesehatan, Kabar & Layanan',
    subtitle: 'Menyampaikan kondisi tubuh, berkonsultasi, dan prosedur layanan.',
    materials: [
      { id: 'A2-2-11', book: 'A2-2', lesson: 11 },
      { id: 'A2-2-12', book: 'A2-2', lesson: 12 },
      { id: 'A2-2-13', book: 'A2-2', lesson: 13 },
      { id: 'A2-2-14', book: 'A2-2', lesson: 14 },
    ],
  },
  {
    step: 14,
    regionId: 'menara_langit',
    title: 'Kehidupan Sehari-hari & Kenangan',
    subtitle: 'Kebiasaan kesehatan, kisah masa lalu, dan rencana lanjutan.',
    materials: [
      { id: 'A2-1-15', book: 'A2-1', lesson: 15 },
      { id: 'A2-1-16', book: 'A2-1', lesson: 16 },
      { id: 'A2-2-15', book: 'A2-2', lesson: 15 },
      { id: 'A2-2-16', book: 'A2-2', lesson: 16 },
    ],
  },
  {
    step: 15,
    regionId: 'menara_langit',
    title: 'Langkah Menuju Cakrawala',
    subtitle: 'Menyatukan seluruh ungkapan A2, cita-cita, dan perjalanan berikutnya.',
    materials: [
      { id: 'A2-1-9', book: 'A2-1', lesson: 9 },
      { id: 'A2-1-10', book: 'A2-1', lesson: 10 },
      { id: 'A2-2-17', book: 'A2-2', lesson: 17 },
      { id: 'A2-2-18', book: 'A2-2', lesson: 18 },
    ],
  },
];

export function formatMaterialLabel(book: string, lesson: number): string {
  return `Irodori ${book} Lesson ${lesson}`;
}

export function getRegionById(regionId: StepCurriculum['regionId']): RegionDefinition {
  return REGIONS.find((r) => r.id === regionId) ?? REGIONS[0];
}

export function getStepCurriculum(step: number): StepCurriculum | undefined {
  return CURRICULUM_STEPS.find((s) => s.step === step);
}
