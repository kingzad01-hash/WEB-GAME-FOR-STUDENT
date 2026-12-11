/**
 * Daftar kata terlarang untuk username (pengecekan sisi klien).
 * Mencakup peran sistem/NPC serta kata kasar umum bahasa Indonesia, Inggris, dan Jepang.
 */
export const RESERVED_NAMES: readonly string[] = [
  'admin',
  'administrator',
  'root',
  'yura',
  'kage',
  'moderator',
  'mod',
  'owner',
  'sensei',
  'guru',
  'support',
  'system',
  'staff',
  'official',
];

export const PROFANITY_FRAGMENTS: readonly string[] = [
  // Bahasa Indonesia umum
  'anjing',
  'anjir',
  'babi',
  'bangsat',
  'bajingan',
  'bangke',
  'brengsek',
  'goblok',
  'goblog',
  'tolol',
  'idiot',
  'bego',
  'bodoh',
  'jancok',
  'jancuk',
  'asu',
  'kontol',
  'memek',
  'jembut',
  'ngentot',
  'entot',
  'pepek',
  'pantek',
  'kimak',
  'keparat',
  'monyet',
  'setan',
  'iblis',
  'lonte',
  'pelacur',
  'perek',
  'sundal',
  'bencong',
  'jablay',
  'tai',
  'taik',
  'cok',
  // Bahasa Inggris umum
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dick',
  'cock',
  'pussy',
  'cunt',
  'whore',
  'slut',
  'nigger',
  'nigga',
  'faggot',
  'retard',
  'porn',
  'nazi',
  // Bahasa Jepang romaji umum
  'baka',
  'aho',
  'kuso',
  'kusottare',
  'shine',
  'shinu',
  'chikusho',
  'kisama',
  'temee',
  'yarou',
  'chinko',
  'manko',
  'oppai',
  'hentai',
  'ecchi',
  'uzai',
  'kimoi',
  'dasai',
  'kasu',
  'gomi',
  'buta',
];

export function findBlockedReason(username: string): string | null {
  const lower = username.trim().toLowerCase();
  const tokens = lower.split('_').filter(Boolean);

  for (const reserved of RESERVED_NAMES) {
    if (lower === reserved || tokens.includes(reserved)) {
      return `Nama "${reserved}" dipesan khusus untuk dunia Yura no Mitsuba.`;
    }
  }

  for (const bad of PROFANITY_FRAGMENTS) {
    if (
      lower === bad ||
      tokens.includes(bad) ||
      (bad.length >= 4 && lower.includes(bad))
    ) {
      return 'Nama mengandung kata yang kurang pantas. Pilih kata lain yang ramah.';
    }
  }

  return null;
}
