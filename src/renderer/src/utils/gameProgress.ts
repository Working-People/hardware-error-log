import { MistakeCard } from '@shared/types';

export const STATUS_XP: Record<string, number> = {
  new: 10,
  located: 40,
  fixed: 100,
  learned: 160,
};

export const STATUS_HINT: Record<string, string> = {
  new: '记录现象并开始定位',
  located: '补全根因和修复方案',
  fixed: '已修复，建议沉淀为经验',
  learned: 'CLEAR，已完成闭环',
};

export function getMistakeXp(status: string): number {
  return STATUS_XP[status] || 0;
}

export function getMistakeGameState(mistake: MistakeCard) {
  return {
    xp: getMistakeXp(mistake.status),
    isClear: mistake.status === 'learned',
    isPending: mistake.status === 'fixed',
  };
}

export function calculateGameProgress(mistakes: MistakeCard[]) {
  const totalXp = mistakes.reduce((sum, m) => sum + getMistakeXp(m.status), 0);
  const level = Math.floor(totalXp / 300) + 1;
  const currentLevelXp = totalXp % 300;
  const nextLevelXp = 300;
  const progressPercent = Math.round((currentLevelXp / nextLevelXp) * 100);
  const clearCount = mistakes.filter((m) => m.status === 'learned').length;
  const pendingCount = mistakes.filter((m) => m.status === 'fixed').length;
  const totalStages = mistakes.length;

  return {
    totalXp,
    level,
    currentLevelXp,
    nextLevelXp,
    progressPercent,
    clearCount,
    pendingCount,
    totalStages,
  };
}
