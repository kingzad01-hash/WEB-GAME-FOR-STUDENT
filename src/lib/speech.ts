export interface SpeechResult {
  ok: boolean;
  error?: string;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakJapanese(
  text: string,
  soundEnabled = true,
): SpeechResult {
  if (!soundEnabled) {
    return {
      ok: false,
      error: 'Suara sedang dimatikan di pengaturan Profil.',
    };
  }

  if (!isSpeechSupported()) {
    return {
      ok: false,
      error: 'Peramban ini belum mendukung pemutaran suara otomatis.',
    };
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.92;
    utterance.pitch = 1.02;

    const voices = window.speechSynthesis.getVoices();
    const jpVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ja'));
    if (jpVoice) {
      utterance.voice = jpVoice;
    }

    window.speechSynthesis.speak(utterance);
    return { ok: true };
  } catch (error) {
    console.error('Gagal memutar suara ja-JP:', error);
    return {
      ok: false,
      error: 'Suara tidak dapat diputar saat ini. Coba lagi sebentar.',
    };
  }
}
