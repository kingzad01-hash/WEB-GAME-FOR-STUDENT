import type { StoryContent } from '../types/app';

let cachedStory: StoryContent | null = null;

export async function loadStoryContent(): Promise<StoryContent> {
  if (cachedStory) {
    return cachedStory;
  }

  try {
    const response = await fetch('/content/story.json');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as StoryContent;
    cachedStory = data;
    return data;
  } catch (error) {
    console.error('Gagal memuat /content/story.json:', error);
    throw new Error('Catatan cerita belum bisa dibuka saat ini. Periksa koneksimu lalu coba lagi.');
  }
}
