import { NextResponse } from 'next/server';
import * as P from '@/lib/prompts';
import { IMAGE_MODEL_LIST } from '@/lib/model-labels';

/** agent 填写字段时需要的可选值 */
export function GET() {
  return NextResponse.json({
    imageModels: IMAGE_MODEL_LIST,
    genres: P.GENRES,
    styleCategories: P.STYLE_CATEGORIES,
    styles: P.STYLE_PRESETS.map((s) => ({ id: s.id, name: s.name, nameEn: s.nameEn, category: s.category, promptFragment: s.promptFragment })),
    sheetSkeleton: P.parseSkeleton().map((l) => ({
      line: l.no,
      label: l.label,
      slots: l.segments.filter((s) => s.kind === 'slot').map((s) => s as { key: string; hint: string }),
    })),
    sheetAutoFilled: { style: '锁定画风片段', l2s0: '已确认外貌' },
    sceneSlots: P.parseSceneSlots(),
    sceneOptionalSlot: '有真实参考才填写',
    turnaroundViews: P.TURNAROUND_VIEWS,
    coverCompositions: P.COVER_COMPOSITIONS.map((c) => ({ key: c.key, label: c.label })),
  });
}
