export const clamp = (value: number, low = 0, high = 1): number => Math.max(low, Math.min(high, value));

export const smooth = (start: number, end: number, value: number): number => {
  if (end <= start) return value >= end ? 1 : 0;
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

export const smoother = (start: number, end: number, value: number): number => {
  if (end <= start) return value >= end ? 1 : 0;
  const t = clamp((value - start) / (end - start));
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export const bell = (inStart: number, inEnd: number, outStart: number, outEnd: number, value: number): number =>
  smooth(inStart, inEnd, value) * (1 - smooth(outStart, outEnd, value));

/**
 * V2.2 五幕连续 3D 电影时间轴（0.0 -> 1.0 对应 1050svh 滚动轨道）
 * 0.00 - 0.17 : Act I   居中顶天立地 3D 胜利女神 + 新版 3D Axis 圣环（支持 360° 自由拖曳环视）
 * 0.17 - 0.28 : Morph   胜利女神表面风化 -> 40,800 熔金粒子旋涡 + 穿云绕飞 -> 逆向结晶凝聚为大卫实体
 * 0.28 - 0.43 : Act II  博物馆 10 万面 3D《大卫头像》140° 绕飞 + 1660 星图（支持 360° 自由拖曳环视）
 * 0.43 - 0.62 : Act III 大卫二次风化 -> 《创造亚当》双手 1mm 引爆日蚀 -> FOV 爆发穿环跃入星海
 * 0.62 - 0.87 : Act IV  全屏无界星海 6 幅 3D 弯曲 WebGL 影像长廊 + 黑洞局部引力场
 * 0.87 - 1.00 : Act V   七星星座终章 + Axis Wordmark + 7 真实外链
 */
export const timeline = {
  // Act I -> Act II 粒子形变与双向结晶窗口
  seraphDissolve: [0.165, 0.246] as const,
  seraphToDavidMorph: [0.168, 0.282] as const,
  davidCondense: [0.206, 0.278] as const,

  // Act II: 3D 博物馆《大卫头像》140° 电影绕飞与二次风化
  davidOrbit: [0.26, 0.425] as const,
  davidDissolve: [0.425, 0.525] as const,

  // Act III: 创世纪真迹双手 & 径向日蚀升维
  handsEnter: [0.435, 0.495] as const,
  handsConverge: [0.445, 0.535] as const,
  eclipse: [0.485, 0.585] as const,
  handsDissolve: [0.54, 0.615] as const,
  warpDive: [0.535, 0.635] as const,

  // 昼夜主题反转（严格同步径向日蚀波前）
  darkTheme: [0.495, 0.575] as const,

  // Act IV: 星海画廊
  galleryEnter: [0.60, 0.655] as const,
  galleryTrack: [0.63, 0.855] as const,
  galleryExit: [0.85, 0.895] as const,

  // Act V: 终章七星与页脚
  constellationEnter: [0.875, 0.94] as const,
  footerReveal: [0.89, 0.97] as const,
} as const;

/** 当前大章节编号 (1..5) */
export const chapterAt = (p: number): number =>
  p < 0.225 ? 1 : p < 0.44 ? 2 : p < 0.62 ? 3 : p < 0.87 ? 4 : 5;

/** 当前编辑文案槽位索引 (0..4) */
export const editorialIndexAt = (p: number): number => chapterAt(p) - 1;

/** 调试与数字键快跳定位点（1–9） */
export const debugStops = [0.03, 0.12, 0.218, 0.258, 0.34, 0.42, 0.515, 0.72, 0.995] as const;
