export interface GalleryItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly titleZh: string;
  readonly era: string;
  readonly tag: string;
  readonly image: string;
  readonly note: string;
  readonly noteZh: string;
  readonly credit: string;
  /** 可选作品直达链接：填入后点击鉴赏浮层将自动展示 VISIT ↗ 外链按钮 */
  readonly url?: string;
}

/**
 * 第四幕星海画廊策展清单。
 * 替换为你自己的作品或摄影时，只需将图片放入 public/gallery/ 并修改此数组（可选填入 url）即可。
 */
export const galleryItems: readonly GalleryItem[] = [
  {
    id: 'winged-form',
    code: 'ARC 01 / 06',
    title: 'The Winged Form',
    titleZh: '萨莫色雷斯的胜利女神',
    era: 'C. 190 BC',
    tag: 'CLASSICAL SCULPTURE',
    image: '/gallery/01.webp',
    note: 'Stone carved to hold wind. Weightless motion captured in marble long before kinematics.',
    noteZh: '石雕承风，在运动学诞生之前以大理石定格失重与秩序。',
    credit: 'Louvre · Public Domain Archive',
  },
  {
    id: 'the-oculus',
    code: 'ARC 02 / 06',
    title: 'The Oculus',
    titleZh: '罗马万神殿穹顶天窗',
    era: '126 AD',
    tag: 'SACRED GEOMETRY',
    image: '/gallery/02.webp',
    note: 'A nine-meter aperture turning sunlight into a living celestial sundial across coffered stone.',
    noteZh: '九米天窗将日光化作穹顶石刻上的活体天球日晷。',
    credit: 'Pantheon, Rome · Wikimedia Commons',
  },
  {
    id: 'the-armillary',
    code: 'ARC 03 / 06',
    title: 'The Armillary',
    titleZh: '黄铜浑天仪',
    era: '1600 AD',
    tag: 'CELESTIAL INSTRUMENT',
    image: '/gallery/03.webp',
    note: 'Concentric brass rings translating an infinite sky into a human axis of measurement.',
    noteZh: '同心黄铜环将无垠天穹转译为人类可丈量的精密轴心。',
    credit: 'Historical Instrument · Wikimedia Commons',
  },
  {
    id: 'pillars-of-creation',
    code: 'ARC 04 / 06',
    title: 'Pillars of Creation',
    titleZh: '鹰状星云 · 创生之柱',
    era: '6,500 LY',
    tag: 'STELLAR NURSERY',
    image: '/gallery/04.webp',
    note: 'Light-years of interstellar dust sculpted by newborn radiation — creation written at cosmic scale.',
    noteZh: '跨越数光年的星际尘埃在新生星光中雕琢成形，宇宙尺度的创生。',
    credit: 'NASA / ESA Hubble · Public Domain',
  },
  {
    id: 'cosmic-cliffs',
    code: 'ARC 05 / 06',
    title: 'Cosmic Cliffs',
    titleZh: '船底座星云 · 宇宙悬崖',
    era: '7,600 LY',
    tag: 'INFRARED HORIZON',
    image: '/gallery/05.webp',
    note: 'Gilded dust ridges bordering deep indigo vacuum — where classical warmth meets infinite void.',
    noteZh: '鎏金尘崖与深靛虚空交界之处，古典暖光与无垠宇宙共振。',
    credit: 'NASA / ESA / CSA / STScI Webb · Public Domain',
  },
  {
    id: 'deep-field',
    code: 'ARC 06 / 06',
    title: 'First Deep Field',
    titleZh: '韦伯第一深场 · 引力透镜',
    era: '13.1 B YRS',
    tag: 'GRAVITATIONAL LENS',
    image: '/gallery/06.webp',
    note: 'Spacetime itself bends ancient starlight into arcs — gravity as the universe’s own optical lens.',
    noteZh: '时空本身将远古星光弯曲成弧，引力即是宇宙自带的光学透镜。',
    credit: 'NASA / ESA / CSA / STScI Webb · Public Domain',
  },
];
