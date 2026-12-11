export type TravelerAvatarId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface TravelerAvatarMeta {
  id: TravelerAvatarId;
  name: string;
  motif: string;
  bgTint: string;
}

export const TRAVELER_AVATARS: TravelerAvatarMeta[] = [
  {
    id: 1,
    name: 'Topi Jerami',
    motif: 'Topi anyaman dengan tangkai semanggi',
    bgTint: '#F2E7CA',
  },
  {
    id: 2,
    name: 'Jubah Lumut',
    motif: 'Jubah berhud hijau lumut hangat',
    bgTint: '#DFECE1',
  },
  {
    id: 3,
    name: 'Tas Pengelana',
    motif: 'Baret lembut dan tali tas kulit',
    bgTint: '#EBE2D3',
  },
  {
    id: 4,
    name: 'Pembawa Lentera',
    motif: 'Lentera kecil bercahaya senja',
    bgTint: '#F3E5CE',
  },
  {
    id: 5,
    name: 'Syal Kabut',
    motif: 'Kacamata bulat dan syal biru kabut',
    bgTint: '#DFE8EE',
  },
  {
    id: 6,
    name: 'Payung Kertas',
    motif: 'Payung kertas warna kelopak senja',
    bgTint: '#F2E0E0',
  },
  {
    id: 7,
    name: 'Penulis Buku',
    motif: 'Pena bulu dan buku catatan kecil',
    bgTint: '#E8E3EC',
  },
  {
    id: 8,
    name: 'Bando Semanggi',
    motif: 'Pita emas dengan dua daun semanggi',
    bgTint: '#E2ECE3',
  },
];

export function isValidAvatarId(id: unknown): id is TravelerAvatarId {
  return typeof id === 'number' && Number.isInteger(id) && id >= 1 && id <= 8;
}

export function getAvatarMeta(id: unknown): TravelerAvatarMeta {
  if (isValidAvatarId(id)) {
    return TRAVELER_AVATARS[id - 1];
  }
  return TRAVELER_AVATARS[0];
}
