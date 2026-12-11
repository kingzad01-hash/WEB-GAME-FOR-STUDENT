import type { TravelerAvatarId } from '../data/avatars';

export type GameId = 'kotoba' | 'kanji' | 'kaiwa' | 'dokkai';

export interface UserStreak {
  count: number;
  lastDate: string | null;
}

export interface UserSettings {
  furigana: boolean;
  romaji: boolean;
  sound: boolean;
  showOnBoard: boolean;
}

export interface UserOnboarding {
  surveyDone: boolean;
  surveySkipped: boolean;
  surveyAt?: unknown;
  placementDone: boolean;
}

export interface SurveyAnswers {
  experience: string;
  kana: string;
  kanji: string;
  goal: string;
  dailyTime: string;
  challenge: string;
}

export interface UserProfile {
  email: string;
  displayName: string;
  createdAt?: unknown;
  xp: number;
  level: number;
  streak: UserStreak;
  settings: UserSettings;
  onboarding: UserOnboarding;
  username?: string;
  usernameLower?: string;
  avatarId?: TravelerAvatarId;
  usernameChangedAt?: unknown;
  unlockOverride?: number;
  seenPrologue?: boolean;
}

export type YuraMood = 'tenang' | 'senang' | 'penasaran' | 'sedih';

export type TimeOfDay = 'pagi' | 'senja' | 'malam';

export interface ClassConfig {
  currentStep: number;
  updatedAt?: unknown;
}

export interface SaveProgressInput {
  stepId: number;
  materialIds: string[];
  stars: number;
  score: number;
}

export interface MaterialRef {
  id: string;
  book: 'A1' | 'A2-1' | 'A2-2';
  lesson: number;
}

export type RegionId =
  | 'desa_awal'
  | 'hutan_embun'
  | 'kota_sungai'
  | 'pegunungan_salju'
  | 'dataran_reruntuhan'
  | 'menara_langit';

export interface RegionDefinition {
  id: RegionId;
  name: string;
  steps: number[];
  atmosphere: string;
  accentColor: string;
}

export interface StepCurriculum {
  step: number;
  regionId: RegionId;
  title: string;
  subtitle: string;
  materials: MaterialRef[];
}

export interface JapaneseToken {
  surface: string;
  reading?: string;
}

export interface JapanesePhrase {
  id: string;
  tokens: JapaneseToken[];
  romaji: string;
  meaningId: string;
  stepId: number;
  materialIds: string[];
}

export interface RegionStory {
  id: RegionId;
  name: string;
  steps: number[];
  mood: YuraMood;
  description: string;
  openingLines: [string, string, string];
  closingLine: string;
}

export interface StopStory {
  stepId: number;
  name: string;
  atmosphere: string;
  yuraId: string;
  yuraJa: {
    tokens: JapaneseToken[];
    romaji: string;
    meaningId: string;
  };
}

export interface StoryContent {
  title: string;
  prologue: string[];
  yuraGreeting: string;
  regions: RegionStory[];
  stops: StopStory[];
  samplePhrases: JapanesePhrase[];
}

export interface TravelerRankInfo {
  title: string;
  minLevel: number;
  maxLevel: number | null;
  description: string;
}

export type KanjiPracticeMode =
  | 'reading'
  | 'meaning'
  | 'dash'
  | 'compose'
  | 'daily_review';

export interface KanjiExample {
  jp: string;
  furigana: string;
  meaning_id: string;
}

export interface KanjiItem {
  id: string;
  kanji: string;
  onyomi: string[];
  kunyomi: string[];
  meaning_id: string;
  stepId: number;
  materialIds: string[];
  examples: KanjiExample[];
  distractors: string[];
}

export interface KanjiMasteryDoc {
  kanjiId: string;
  box: number; // 1..5
  nextReview: Date;
  correct: number;
  wrong: number;
}

export interface KanjiQuestion {
  id: string;
  item: KanjiItem;
  mode: Exclude<KanjiPracticeMode, 'dash' | 'daily_review'>;
  promptLabel: string;
  promptPrimary: string;
  promptSecondary?: string;
  promptExample?: KanjiExample;
  options: string[];
  correctOption: string;
  speakText: string;
}

export interface KanjiSessionConfig {
  stepId: number;
  mode: KanjiPracticeMode;
  fixedItemIds?: string[];
}

export interface KanjiSessionResult {
  stars: number;
  score: number;
  correctCount: number;
  totalQuestions: number;
  xpEarned: number;
  maxCombo: number;
  missedItems: KanjiItem[];
}

export interface StartKanjiSessionOptions {
  stepId: number;
  mode: KanjiPracticeMode;
  fixedItemIds?: string[];
}

export type KanjiBattleStage = 1 | 2 | 3 | 4;

export type KanjiBattleQuestionType =
  | 'kanji_to_reading'
  | 'kanji_to_meaning'
  | 'meaning_to_kanji'
  | 'reading_to_kanji';

export interface KanjiBattleQuestion {
  id: string;
  item: KanjiItem;
  type: KanjiBattleQuestionType;
  promptLabel: string;
  promptPrimary: string;
  options: string[];
  correctOption: string;
  speakText: string;
}

export interface KanjiBattleProgressDoc {
  stage: KanjiBattleStage;
  stars: number;
  cleared: boolean;
  bestHp: number;
  lastPlayed?: Date;
}

export interface KanjiBattleDailyDoc {
  xp: number;
  rewardedStages: string[];
  duelCount?: number;
  rewardedRooms?: string[];
}

export interface KanjiBattleConfig {
  stepId: number;
  stage: KanjiBattleStage;
  onFinish?: (result: KanjiBattleFinishResult) => void;
}

export interface StartKanjiBattleOptions {
  stepId: number;
  stage: KanjiBattleStage;
  onFinish?: (result: KanjiBattleFinishResult) => void;
}

export interface KanjiBattleFinishResult {
  stars: number;
  won: boolean;
}

export type KageExpression = 'idle' | 'serang' | 'terkena' | 'tenang';

export type KageCharacterId =
  | 'bonyari'
  | 'gucha'
  | 'sassa'
  | 'kachikochi'
  | 'kuragariou';

export interface KageLine {
  jp: string;
  romaji: string;
  id: string;
}

export interface KageShadowCharacter {
  id: Exclude<KageCharacterId, 'kuragariou'>;
  name: string;
  jp: string;
  romaji: string;
  look: string;
  colors: {
    body: string;
    accent: string;
  };
  lines: {
    intro: KageLine;
    hit: KageLine;
    playerWrong: KageLine;
    defeat: KageLine;
  };
}

export interface KageGuardianCharacter {
  id: 'kuragariou';
  name: string;
  jp: string;
  romaji: string;
  look: string;
  colors: {
    body: string;
    accent: string;
  };
  cloakColors: [string, string, string, string, string, string];
  phase2AtHp: number;
  phase2TimerSec: number;
  lines: {
    intro: KageLine;
    playerWrong: KageLine;
    phase2: KageLine;
    hit: KageLine;
    confession: KageLine;
    defeat: KageLine;
    yuraReply: KageLine;
  };
}

export interface KageContent {
  shadows: KageShadowCharacter[];
  guardian: KageGuardianCharacter;
}

export type DuelRoomStatus = 'waiting' | 'playing' | 'finished';

export interface DuelAnswer {
  choice: number; // 0..3, atau -1 jika waktu habis
  ms: number;
  correct: boolean;
}

export interface DuelPlayer {
  username: string;
  avatarId: number;
  rating: number;
  score: number;
  lastSeen: unknown;
  answers: Record<string, DuelAnswer>;
}

export interface DuelRoom {
  code: string;
  hostUid: string;
  guestUid: string | null;
  stepId: number;
  rounds: number;
  seed: number;
  status: DuelRoomStatus;
  currentRound: number;
  roundStartedAt: unknown;
  createdAt: unknown;
  players: Record<string, DuelPlayer>;
  winnerUid: string | null;
}

export interface BattleBoardEntry {
  uid: string;
  username: string;
  avatarId: number;
  wins: number;
  losses: number;
  draws: number;
  rating: number;
  lastRoomId: string;
  updatedAt?: unknown;
  showOnBoard: boolean;
  hiddenByAdmin: boolean;
}

export type KaiwaCharacterExpression = 'netral' | 'senang' | 'bingung';

export type KaiwaChoiceQuality = 'best' | 'ok' | 'rude' | 'wrong';

export interface KaiwaCharacter {
  id: string;
  name: string;
  role_id: string;
  look?: 'traveler' | 'villager' | 'elder' | 'merchant';
  cloakColor?: string;
  hairColor?: string;
  accentColor?: string;
}

export interface KaiwaChoice {
  jp: string;
  furigana: string;
  romaji?: string;
  translation_id: string;
  quality: KaiwaChoiceQuality;
  feedback_id: string;
  next: string;
  affinityDelta: number;
}

export interface KaiwaNode {
  id: string;
  speaker: string;
  speakerId?: string;
  expression?: KaiwaCharacterExpression;
  jp: string;
  furigana: string;
  romaji: string;
  translation_id: string;
  next?: string;
  choices?: KaiwaChoice[];
}

export interface KaiwaHyogenUnlock {
  id?: string;
  jp: string;
  furigana: string;
  romaji?: string;
  meaning_id: string;
  usage_id: string;
}

export interface KaiwaScene {
  sceneId: string;
  stepId: number;
  materialIds: string[];
  title_id: string;
  setting: string;
  characters: KaiwaCharacter[];
  nodes: KaiwaNode[];
  hyogenUnlocks: KaiwaHyogenUnlock[];
}

export interface KaiwaSceneFinishResult {
  stars: number;
  score: number;
}

export interface KaiwaSceneConfig {
  sceneId: string;
  stepId?: number;
  onFinish?: (result: KaiwaSceneFinishResult) => void;
}

export interface StartKaiwaSceneOptions {
  sceneId: string;
  stepId?: number;
  onFinish?: (result: KaiwaSceneFinishResult) => void;
}

export interface UserHyogenDoc {
  id: string;
  sceneId: string;
  stepId: number;
  jp: string;
  furigana: string;
  romaji?: string;
  meaning_id: string;
  usage_id: string;
  unlockedAt?: Date;
}

export type DokkaiDocumentType =
  | 'notice'
  | 'email'
  | 'schedule'
  | 'sign'
  | 'story';

export type DokkaiSettingId =
  | 'penginapan'
  | 'pasar_sungai'
  | 'perpustakaan_tua'
  | 'stasiun_kereta_uap'
  | 'menara';

export interface DokkaiDocument {
  id: string;
  title_id?: string;
  type: DokkaiDocumentType;
  jp: string | string[];
  furigana: string | string[];
}

export interface DokkaiClue {
  id: string;
  docId: string;
  sentenceIndex: number;
  explanation_id: string;
}

export interface DokkaiQuestion {
  id: string;
  prompt_id: string;
  options: string[];
  answer: string;
  clueIds: string[];
  explanation_id: string;
}

export interface DokkaiSuspect {
  id: string;
  name: string;
  profile_jp: string;
  profile_furigana?: string;
  profile_id?: string;
  look?: 'traveler' | 'villager' | 'elder' | 'merchant';
  cloakColor?: string;
  hairColor?: string;
  accentColor?: string;
}

export interface DokkaiSolution {
  suspectId: string;
  supportingClueIds?: string[];
  reasoning_id: string;
}

export interface DokkaiCase {
  caseId: string;
  stepId: number;
  materialIds: string[];
  title_id: string;
  intro_id?: string;
  setting?: DokkaiSettingId;
  mini: boolean;
  documents: DokkaiDocument[];
  clues: DokkaiClue[];
  questions: DokkaiQuestion[];
  suspects: DokkaiSuspect[];
  solution: DokkaiSolution;
}

export interface DokkaiFinishResult {
  stars: number;
  score: number;
}

export interface DokkaiCaseConfig {
  caseId: string;
  stepId?: number;
  onFinish?: (result: DokkaiFinishResult) => void;
}

export interface StartDokkaiCaseOptions {
  caseId: string;
  stepId?: number;
  onFinish?: (result: DokkaiFinishResult) => void;
}

export type DailyTaskId = 'kanji' | 'kaiwa' | 'dokkai';

export interface DailyTaskEntry {
  done: boolean;
  score: number;
  at?: Date;
}

export interface UserDailyDoc {
  dayKey: string;
  tasks: Partial<Record<DailyTaskId, DailyTaskEntry>>;
  allDone: boolean;
  xpEarned: number;
  completedAt?: Date;
}

export interface DailyKanjiPlan {
  stepId: number;
  mode: Exclude<KanjiPracticeMode, 'dash' | 'daily_review'>;
  fixedItemIds: string[];
  dueCount: number;
  totalQuestions: number;
}

export interface DailyKaiwaPlan {
  stepId: number;
  scene: KaiwaScene;
  minStars: number;
}

export interface DailyDokkaiPlan {
  stepId: number;
  caseData: DokkaiCase;
  minStars: number;
}

export interface DailyChallengePlan {
  dayKey: string;
  weekKey: string;
  classStep: number;
  kanji: DailyKanjiPlan | null;
  kaiwa: DailyKaiwaPlan | null;
  dokkai: DailyDokkaiPlan | null;
}

export interface LeaderboardEntry {
  uid: string;
  username: string;
  avatarId: number;
  showOnBoard: boolean;
  hiddenByAdmin: boolean;
  weeklyXp: number;
  weekKey: string;
  totalXp: number;
  daysCompleted: number;
  lastCompletedDay: string;
  streak: number;
  updatedAt?: Date;
}

export interface DailyBoardStudent {
  uid: string;
  username: string;
  avatarId: number;
  xpEarned: number;
  level?: number;
  showOnBoard: boolean;
  completedAt?: Date;
}

export type AdminRole = 'owner' | 'teacher';

export interface AdminDoc {
  uid: string;
  email: string;
  role: AdminRole;
  addedAt?: Date | null;
  addedBy: string;
}

export interface AdminLogEntry {
  id: string;
  adminUid: string;
  action: string;
  target: string;
  at?: Date | null;
}

export interface AnnouncementConfig {
  text: string;
  active: boolean;
  until: Date | null;
  updatedAt?: Date | null;
}

export interface AdminStudentRow {
  uid: string;
  profile: UserProfile;
  unlockedMax: number;
  lastActiveAt: Date | null;
}

export interface AdminStudentProgressItem {
  id: string;
  game: string;
  contentId: string;
  stepId: number;
  stars: number;
  score: number;
  updatedAt: Date | null;
}

export type BadgeKind = 'material' | 'step' | 'guardian' | 'region';

export interface UserBadgeDoc {
  id: string;
  earnedAt: Date | null;
}

export interface AdminStudentDetail {
  uid: string;
  profile: UserProfile;
  unlockedMax: number;
  dailyRecords: UserDailyDoc[];
  progressItems: AdminStudentProgressItem[];
  hyogenCount: number;
  badgeIds: string[];
  kanjiMasteredCount: number;
  kanjiTotalCount: number;
  battleBoard: BattleBoardEntry | null;
  surveyAnswers: SurveyAnswers | null;
  surveyAt: Date | null;
}

export interface AdminDailyRecapData {
  dayKey: string;
  finished: Array<{
    uid: string;
    username: string;
    email: string;
    avatarId: number;
    xpEarned: number;
    completedAt: Date | null;
    unlockedMax: number;
  }>;
  unfinished: Array<{
    uid: string;
    username: string;
    email: string;
    avatarId: number;
    streakCount: number;
    unlockedMax: number;
    missedThreeDays: boolean;
  }>;
}
