import type { SurveyAnswers } from '../types/app';

export interface SurveyQuestion {
  key: keyof SurveyAnswers;
  question: string;
  helper: string;
  options: {
    value: string;
    label: string;
  }[];
}

export const SURVEY_QUESTIONS: SurveyQuestion[] = [
  {
    key: 'experience',
    question: 'Sudah berapa lama belajar bahasa Jepang?',
    helper: 'Yura akan menyesuaikan nada pengantar di sepanjang jalan.',
    options: [
      { value: 'belum pernah', label: 'Belum pernah' },
      { value: 'kurang dari 3 bulan', label: 'Kurang dari 3 bulan' },
      { value: '3-12 bulan', label: '3–12 bulan' },
      { value: 'lebih dari 1 tahun', label: 'Lebih dari 1 tahun' },
    ],
  },
  {
    key: 'kana',
    question: 'Seberapa lancar membaca hiragana dan katakana?',
    helper: 'Tidak masalah jika masih perlu melihat cara baca.',
    options: [
      { value: 'belum bisa', label: 'Belum bisa' },
      { value: 'sebagian', label: 'Sebagian' },
      { value: 'hampir semua', label: 'Hampir semua' },
      { value: 'lancar', label: 'Lancar' },
    ],
  },
  {
    key: 'kanji',
    question: 'Perkiraan jumlah kanji yang dikenal?',
    helper: 'Hanya perkiraan kasar saja sudah cukup.',
    options: [
      { value: '0', label: '0' },
      { value: '1-50', label: '1–50' },
      { value: '51-150', label: '51–150' },
      { value: 'lebih dari 150', label: 'Lebih dari 150' },
    ],
  },
  {
    key: 'goal',
    question: 'Tujuan utama belajar bahasa Jepang?',
    helper: 'Mengetahui arah tujuanmu membuat perjalanan lebih bermakna.',
    options: [
      { value: 'lulus JFT-Basic', label: 'Lulus JFT-Basic' },
      { value: 'bekerja di Jepang', label: 'Bekerja di Jepang' },
      { value: 'hobi dan budaya', label: 'Hobi dan budaya' },
      { value: 'lainnya', label: 'Lainnya' },
    ],
  },
  {
    key: 'dailyTime',
    question: 'Waktu belajar per hari?',
    helper: 'Ritme pelan yang konsisten lebih hangat daripada terburu-buru.',
    options: [
      { value: 'kurang dari 15 menit', label: 'Kurang dari 15 menit' },
      { value: '15-30 menit', label: '15–30 menit' },
      { value: '30-60 menit', label: '30–60 menit' },
      { value: 'lebih dari 1 jam', label: 'Lebih dari 1 jam' },
    ],
  },
  {
    key: 'challenge',
    question: 'Kendala terbesar yang paling terasa saat ini?',
    helper: 'Catatan ini membantu kami menyusun latihan yang lebih ramah.',
    options: [
      { value: 'kanji', label: 'Kanji' },
      { value: 'mendengar', label: 'Mendengar' },
      { value: 'membaca', label: 'Membaca' },
      { value: 'berbicara', label: 'Berbicara' },
      { value: 'tata bahasa', label: 'Tata bahasa' },
    ],
  },
];
