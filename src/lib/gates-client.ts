import type { Project } from './types';
/** 与服务器 gates() 相同的判断，仅用于前端禁用按钮（服务器仍会再校验） */
export function clientGates(p: Project) {
  const allCharsLocked = p.characters.length > 0 && p.characters.every((c) => c.locked);
  return {
    storyOk: p.story.confirmed,
    styleLocked: p.story.confirmed && p.style.locked,
    allCharsLocked: p.style.locked && allCharsLocked,
    canScenes: p.style.locked && allCharsLocked,
    canStoryboard: p.style.locked && allCharsLocked,
  };
}
