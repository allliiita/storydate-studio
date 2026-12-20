/** 给 agent（和人）看的接口说明：/agents 页面和 GET /api 共用这一份 */

export const API_OVERVIEW = {
  name: 'StoryDate Studio API',
  auth: '无需登录（除非部署时设置了 APP_PASSWORD）',
  rules: [
    '所有修改和生成都用 POST /api/projects/{id}/action，请求体是 JSON，必须有 type 字段，返回修改后的完整项目。',
    '流程有门禁：上一步没确认，下一步的操作会返回 409 和中文原因。先用 GET /api/projects/{id}?view=status 看 next 字段，知道下一步该做什么。',
    'paid=true 的操作会调用付费模型，每次只出 1 张图（或 1 次 DeepSeek 调用），失败不会自动重试。不要循环调用，也不要自动重抽；要不要重画由人在验收时决定。',
    '多个 agent 可以同时操作同一个项目：服务器会在冲突时自动基于最新数据重放操作，已经生成的图不会重复花钱。',
    '新增类操作（addCharacter/addScene/addSheet/addShot）的新对象在返回项目对应数组的最后一个。',
    '提示词全部由服务器按原文模板拼装，agent 只需要填写字段（外貌、场景槽位、分镜文字等），不要自己写完整提示词。',
    '错误码：400 请求格式错，404 项目不存在，409 门禁未放行或参数不合法，502 模型调用失败，503 冲突重试仍失败。',
  ],
  endpoints: [
    { method: 'GET', path: '/api', desc: '这份说明（JSON）' },
    { method: 'GET', path: '/api/catalog', desc: '可选值：画风预设、题材、设定图骨架槽位、场景槽位、四视图、封面构图、生图模型' },
    { method: 'GET', path: '/api/projects', desc: '故事列表（摘要：标题、进度、图片数、费用）' },
    { method: 'POST', path: '/api/projects', desc: '新建故事，body 可选 {"title":"..."}，返回 {"id"}' },
    { method: 'GET', path: '/api/projects/{id}', desc: '完整项目 JSON' },
    { method: 'GET', path: '/api/projects/{id}?view=status', desc: '只看各步骤进度和下一步提示（小）' },
    { method: 'DELETE', path: '/api/projects/{id}', desc: '永久删除故事和全部图片' },
    { method: 'POST', path: '/api/projects/{id}/action', desc: '执行一个操作（见 actions）' },
    { method: 'GET', path: '/api/img/{image.path}', desc: '原图；加 ?thumb=1 取 480 宽的小图。image.path 在项目 images[imageId].path 里' },
  ],
};

export interface ActionDoc { type: string; step: string; params: string; desc: string; paid?: boolean }

export const ACTIONS: ActionDoc[] = [
  { step: '① 故事卡', type: 'updateStory', params: 'story: {title?, synopsis?, setting?, genre?, script?, lookMood?}', desc: '修改故事卡（确认后要先 unconfirmStory）。genre 取 catalog.genres 的 id；script 是分镜用的剧本原文；lookMood 选填，只给画风确认图当氛围提示（建议英文、不含对白），留空用简介' },
  { step: '① 故事卡', type: 'confirmStory', params: '', desc: '确认故事卡（标题和简介必填）' },
  { step: '① 故事卡', type: 'unconfirmStory', params: '', desc: '重新打开故事卡修改' },
  { step: '① 故事卡', type: 'setImageModel', params: 'modelId', desc: '切换生图模型，取 catalog.imageModels 的 id' },

  { step: '② 画风', type: 'selectStyle', params: 'presetId', desc: '选画风，取 catalog.styles 的 id（锁定后不可改）' },
  { step: '② 画风', type: 'generateLookdev', params: '', desc: '生成 1 张画风确认图（2:3）', paid: true },
  { step: '② 画风', type: 'lockStyle', params: '', desc: '锁定画风（之后所有图都用它）' },
  { step: '② 画风', type: 'unlockStyle', params: '', desc: '手动解锁重选；已生成的图保留' },

  { step: '③ 角色', type: 'addCharacter', params: 'name?', desc: '新增角色' },
  { step: '③ 角色', type: 'updateCharacter', params: 'id, name?, appearance?', desc: '改名字/外貌（外貌确认后不能改）' },
  { step: '③ 角色', type: 'deleteCharacter', params: 'id', desc: '删除角色' },
  { step: '③ 角色', type: 'confirmAppearance', params: 'id', desc: '确认外貌文字（之后逐字进入每张含该角色的图）' },
  { step: '③ 角色', type: 'unconfirmAppearance', params: 'id', desc: '取消确认外貌' },
  { step: '③ 角色', type: 'generatePortrait', params: 'id', desc: '生成 1 张定妆照（参考图：画风确认图）', paid: true },
  { step: '③ 角色', type: 'confirmPortrait', params: 'id', desc: '确认定妆照' },
  { step: '③ 角色', type: 'unconfirmPortrait', params: 'id', desc: '取消确认定妆照' },
  { step: '③ 角色', type: 'extractDna', params: 'id', desc: '可选：用 DeepSeek 从定妆照提取 8 维特征', paid: true },
  { step: '③ 角色', type: 'setUseDna', params: 'id, value: boolean', desc: '生图时是否附加特征块' },
  { step: '③ 角色', type: 'addSheet', params: "charId, kind: 'ds'|'turnaround', title?, viewId?", desc: "新增设定图。ds=drama-skills 骨架；turnaround=单视图，viewId 取 catalog.turnaroundViews" },
  { step: '③ 角色', type: 'updateSheet', params: "charId, sheetId, values?, title?, viewId?, aspect?: '2:3'|'16:9'", desc: 'ds 设定图的 values 键见 catalog.sheetSkeleton 的 slot key（style 和 l2s0 由服务器自动填）' },
  { step: '③ 角色', type: 'deleteSheet', params: 'charId, sheetId', desc: '删除设定图' },
  { step: '③ 角色', type: 'generateSheet', params: 'charId, sheetId', desc: '生成 1 张设定图（参考图：画风图 + 定妆照）', paid: true },
  { step: '③ 角色', type: 'confirmSheet', params: 'charId, sheetId', desc: '确认设定图' },
  { step: '③ 角色', type: 'unconfirmSheet', params: 'charId, sheetId', desc: '取消确认设定图' },
  { step: '③ 角色', type: 'lockCharacter', params: 'id', desc: '锁定角色（外貌和定妆照都确认后）' },
  { step: '③ 角色', type: 'unlockCharacter', params: 'id', desc: '解锁角色' },

  { step: '④ 场景', type: 'addScene', params: 'name?', desc: '新增场景（需要全部角色已锁定）' },
  { step: '④ 场景', type: 'updateScene', params: 'id, name?, values?', desc: 'values 的键是 catalog.sceneSlots 里的槽位名（全部必填），另有可选键「有真实参考才填写」' },
  { step: '④ 场景', type: 'deleteScene', params: 'id', desc: '删除场景' },
  { step: '④ 场景', type: 'generateScene', params: 'id', desc: '生成 1 张场景图（无人空镜，参考图：画风图）', paid: true },
  { step: '④ 场景', type: 'confirmScene', params: 'id', desc: '确认场景图' },
  { step: '④ 场景', type: 'unconfirmScene', params: 'id', desc: '取消确认场景图' },

  { step: '⑤ 分镜', type: 'setRequirement', params: 'value', desc: '分镜要求（给 DeepSeek 起草用）' },
  { step: '⑤ 分镜', type: 'draftStoryboard', params: '', desc: '用 DeepSeek 按剧本起草分镜（替换未出图的镜头）', paid: true },
  { step: '⑤ 分镜', type: 'addShot', params: '', desc: '新增空镜头' },
  { step: '⑤ 分镜', type: 'updateShot', params: 'id, visualDesc?, audioDesc?, characterIds?, sceneId?', desc: '编辑镜头。visualDesc 里写 <角色名> 会自动识别出场角色' },
  { step: '⑤ 分镜', type: 'deleteShot', params: 'id', desc: '删除镜头' },

  { step: '⑥ 剧情图', type: 'generateShot', params: 'id', desc: '生成该镜头 1 张剧情图（参考图：画风图 + 出场角色设定图/定妆照 + 场景图）', paid: true },
  { step: '⑦ 验收', type: 'approveShot', params: 'id', desc: '通过' },
  { step: '⑦ 验收', type: 'markRework', params: 'id, note?', desc: '标记需要返工（不会自动重画）' },
  { step: '⑦ 验收', type: 'reopenShot', params: 'id', desc: '撤销通过' },
  { step: '⑦ 验收', type: 'restoreShotVersion', params: 'id, imageId', desc: '换回该镜头的历史版本' },
  { step: '⑦ 验收', type: 'editShot', params: 'id, focusHint', desc: '在当前图基础上局部修改 1 次，focusHint 写要改什么', paid: true },

  { step: '⑧ 封面', type: 'generateCover', params: "key: 'portrait'|'dramatic'|'symbolic', protagonistId?", desc: '生成 1 张 9:16 封面候选', paid: true },
  { step: '⑧ 封面', type: 'chooseCover', params: 'imageId', desc: '选定封面' },
  { step: '⑧ 封面', type: 'updateOverlay', params: 'overlay: {fontSize?, color?, shadow?, topPct?}', desc: '封面标题文字的样式（只在预览叠加，不进图片）' },
];
