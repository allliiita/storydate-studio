import type { Project, ProjectSummary } from './types';

/** 流水线 8 步：每步是否完成、是否可进入、下一步该做什么（前端导航、首页卡片、agent 接口共用） */
export const STEPS = [
  { key: 'story', label: '故事卡' },
  { key: 'style', label: '画风确认' },
  { key: 'characters', label: '角色' },
  { key: 'scenes', label: '场景' },
  { key: 'storyboard', label: '分镜' },
  { key: 'shots', label: '剧情图' },
  { key: 'review', label: '验收' },
  { key: 'cover', label: '封面' },
] as const;
export type StepKey = (typeof STEPS)[number]['key'];

export interface StepState {
  key: StepKey;
  label: string;
  done: boolean;
  open: boolean; // 门禁是否已放行
  hint: string; // 还差什么
}

export function stepStates(p: Project): StepState[] {
  const chars = p.characters;
  const allCharsLocked = chars.length > 0 && chars.every((c) => c.locked);
  const shots = p.storyboard.shots;
  const pre = p.style.locked && allCharsLocked;
  const s = (key: StepKey, done: boolean, open: boolean, hint: string): StepState => ({
    key, label: STEPS.find((x) => x.key === key)!.label, done, open, hint,
  });
  const unlockedChars = chars.filter((c) => !c.locked).map((c) => c.name);
  const unconfirmedScenes = p.scenes.filter((x) => !x.confirmed).map((x) => x.name);
  const noImage = shots.filter((x) => !x.imageId).length;
  const notApproved = shots.filter((x) => x.status !== 'approved').length;
  return [
    s('story', p.story.confirmed, true, p.story.confirmed ? '已确认' : '填写标题和简介后点「确认故事卡」'),
    s('style', p.style.locked, p.story.confirmed,
      p.style.locked ? '已锁定' : !p.style.presetId ? '选一个画风' : !p.style.lookdevImageId ? '生成 1 张画风确认图' : '确认无误后锁定画风'),
    s('characters', allCharsLocked, p.story.confirmed && p.style.locked,
      chars.length === 0 ? '添加角色' : allCharsLocked ? `${chars.length} 个角色已锁定` : `待锁定：${unlockedChars.join('、')}`),
    s('scenes', p.scenes.length > 0 && unconfirmedScenes.length === 0, pre,
      p.scenes.length === 0 ? '添加场景' : unconfirmedScenes.length ? `待确认：${unconfirmedScenes.join('、')}` : `${p.scenes.length} 个场景已确认`),
    s('storyboard', shots.length > 0, pre, shots.length ? `${shots.length} 个镜头` : '起草或手动添加镜头'),
    s('shots', shots.length > 0 && noImage === 0, pre, shots.length === 0 ? '先写分镜' : noImage ? `还有 ${noImage} 张未生成` : '全部已生成'),
    s('review', shots.length > 0 && notApproved === 0, pre, shots.length === 0 ? '先写分镜' : notApproved ? `还有 ${notApproved} 张待通过` : '全部通过'),
    s('cover', !!p.cover.chosenImageId, allCharsLocked && p.style.locked, p.cover.chosenImageId ? '已选定' : '生成并选定封面'),
  ];
}

/** 当前该做的那一步（第一个未完成且已放行的步骤） */
export function currentStep(p: Project): StepState {
  const st = stepStates(p);
  return st.find((x) => !x.done && x.open) ?? st[st.length - 1];
}

export function projectSummary(p: Project): ProjectSummary {
  const st = stepStates(p);
  const firstShot = p.storyboard.shots.find((x) => x.imageId)?.imageId;
  const thumbId = p.cover.chosenImageId || firstShot || p.style.lookdevImageId || p.characters.find((c) => c.portraitImageId)?.portraitImageId;
  const imgs = Object.values(p.images);
  return {
    id: p.id,
    title: p.story.title || '（未命名故事）',
    synopsis: p.story.synopsis,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    thumbPath: thumbId ? p.images[thumbId]?.path : undefined,
    doneSteps: st.filter((x) => x.done).length,
    totalSteps: st.length,
    current: currentStep(p).label,
    imageCount: imgs.length,
    costUsd: Math.round(imgs.reduce((a, b) => a + (b.estCostUsd || 0), 0) * 1000) / 1000,
  };
}
