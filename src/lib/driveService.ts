import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.readonly'] as const;

export interface DriveFileMeta {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}

export type ParsedDriveLink =
  | { kind: 'folder'; id: string }
  | { kind: 'file'; id: string }
  | { kind: 'unknown'; id: string };

let cachedDriveAccessToken: string | null = null;
let isConnectingDrive = false;

onAuthStateChanged(auth, (user) => {
  if (!user && !isConnectingDrive) {
    cachedDriveAccessToken = null;
  }
});

export function getCachedDriveToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearCachedDriveToken(): void {
  cachedDriveAccessToken = null;
}

export async function connectGoogleDrive(): Promise<string> {
  const driveProvider = new GoogleAuthProvider();
  DRIVE_SCOPES.forEach((scope) => driveProvider.addScope(scope));
  driveProvider.setCustomParameters({ prompt: 'consent select_account' });

  isConnectingDrive = true;
  try {
    const result = await signInWithPopup(auth, driveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Izin akses Google Drive belum diberikan. Silakan coba lagi dan izinkan akses baca Drive.',
      );
    }
    cachedDriveAccessToken = credential.accessToken;
    return cachedDriveAccessToken;
  } catch (error) {
    console.error('Gagal menghubungkan Google Drive:', error);
    throw error;
  } finally {
    isConnectingDrive = false;
  }
}

export function parseDriveLink(rawInput: string): ParsedDriveLink {
  const input = rawInput.trim();
  if (!input) {
    throw new Error('Masukkan link Google Drive terlebih dahulu.');
  }

  const folderMatch = /\/folders\/([a-zA-Z0-9_-]{8,})/i.exec(input);
  if (folderMatch?.[1]) {
    return { kind: 'folder', id: folderMatch[1] };
  }

  const fileMatch = /\/file\/d\/([a-zA-Z0-9_-]{8,})/i.exec(input);
  if (fileMatch?.[1]) {
    return { kind: 'file', id: fileMatch[1] };
  }

  try {
    const url = new URL(input);
    const idParam = url.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{8,}$/.test(idParam)) {
      return { kind: 'unknown', id: idParam };
    }
  } catch {
    // bukan URL valid, cek sebagai ID langsung
  }

  if (/^[a-zA-Z0-9_-]{10,}$/.test(input)) {
    return { kind: 'unknown', id: input };
  }

  throw new Error(
    'Format link Google Drive tidak dikenali. Gunakan link /file/d/ID, /folders/ID, atau ?id=ID.',
  );
}

function getDriveAuthHeadersAndKey(explicitToken?: string | null): {
  apiKey: string;
  headers: Record<string, string>;
} {
  const token = explicitToken ?? cachedDriveAccessToken;
  const apiKey = (import.meta.env.VITE_DRIVE_API_KEY as string | undefined)?.trim() || '';

  if (token) {
    return {
      apiKey: '',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    };
  }

  if (apiKey) {
    return {
      apiKey,
      headers: {},
    };
  }

  throw new Error(
    'Kunci Google Drive publik belum tersedia. Klik "Hubungkan Drive" untuk membaca file langsung dengan akun Google.',
  );
}

async function handleDriveHttpError(
  response: Response,
  contextLabel: string,
): Promise<never> {
  const bodyText = await response.text().catch(() => '');
  console.error(
    `Google Drive API error (${response.status}) [${contextLabel}]:`,
    bodyText,
  );

  if (response.status === 401) {
    cachedDriveAccessToken = null;
    throw new Error(
      'Sesi Google Drive kedaluwarsa. Klik "Hubungkan Drive" ulang untuk memperbarui akses.',
    );
  }

  if (response.status === 403 || response.status === 404) {
    throw new Error(
      'File belum dibagikan sebagai Siapa saja yang memiliki link',
    );
  }

  throw new Error(
    `Gagal mengakses Google Drive (${response.status}). ${bodyText.slice(0, 180)}`,
  );
}

export async function listDriveFolderPdfs(
  folderId: string,
  accessToken?: string | null,
): Promise<DriveFileMeta[]> {
  const { apiKey, headers } = getDriveAuthHeadersAndKey(accessToken);
  const queryStr = `'${folderId}' in parents and mimeType='application/pdf' and trashed=false`;
  const params = new URLSearchParams({
    q: queryStr,
    pageSize: '100',
    fields: 'files(id,name,mimeType,size)',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });
  if (apiKey) params.set('key', apiKey);

  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    { headers },
  );

  if (!response.ok) {
    await handleDriveHttpError(response, `files.list folder=${folderId}`);
  }

  const data = (await response.json()) as {
    files?: Array<{
      id?: string;
      name?: string;
      mimeType?: string;
      size?: string | number;
    }>;
  };

  return (data.files || [])
    .filter((f) => Boolean(f.id && f.name))
    .map((f) => ({
      id: String(f.id),
      name: String(f.name),
      mimeType: String(f.mimeType || 'application/pdf'),
      size: Number(f.size || 0),
    }));
}

export async function getDriveFileMetadata(
  fileId: string,
  accessToken?: string | null,
): Promise<DriveFileMeta> {
  const { apiKey, headers } = getDriveAuthHeadersAndKey(accessToken);
  const params = new URLSearchParams({
    fields: 'id,name,mimeType,size',
    supportsAllDrives: 'true',
  });
  if (apiKey) params.set('key', apiKey);

  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    { headers },
  );

  if (!response.ok) {
    await handleDriveHttpError(response, `files.get id=${fileId}`);
  }

  const raw = (await response.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    size?: string | number;
  };

  return {
    id: String(raw.id || fileId),
    name: String(raw.name || `${fileId}.pdf`),
    mimeType: String(raw.mimeType || 'application/pdf'),
    size: Number(raw.size || 0),
  };
}

export async function resolveDrivePdfsFromLink(
  link: string,
  accessToken?: string | null,
): Promise<DriveFileMeta[]> {
  const parsed = parseDriveLink(link);

  if (parsed.kind === 'folder') {
    const files = await listDriveFolderPdfs(parsed.id, accessToken);
    if (files.length === 0) {
      throw new Error(
        'Tidak ada file PDF ditemukan di folder Google Drive tersebut.',
      );
    }
    return files;
  }

  const meta = await getDriveFileMetadata(parsed.id, accessToken);
  if (meta.mimeType === 'application/vnd.google-apps.folder') {
    const files = await listDriveFolderPdfs(meta.id, accessToken);
    if (files.length === 0) {
      throw new Error(
        'Tidak ada file PDF ditemukan di folder Google Drive tersebut.',
      );
    }
    return files;
  }

  if (meta.mimeType !== 'application/pdf' && !meta.name.toLowerCase().endsWith('.pdf')) {
    throw new Error(
      `File "${meta.name}" bertipe ${meta.mimeType}, bukan berkas PDF.`,
    );
  }

  return [meta];
}

export async function downloadDrivePdfBytes(
  fileId: string,
  accessToken?: string | null,
): Promise<ArrayBuffer> {
  const { apiKey, headers } = getDriveAuthHeadersAndKey(accessToken);
  const params = new URLSearchParams({
    alt: 'media',
    supportsAllDrives: 'true',
  });
  if (apiKey) params.set('key', apiKey);

  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`,
    { headers },
  );

  if (!response.ok) {
    await handleDriveHttpError(response, `files.media id=${fileId}`);
  }

  return response.arrayBuffer();
}
