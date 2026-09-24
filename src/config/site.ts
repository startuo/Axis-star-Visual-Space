/** Temporary, self-hosted typography; this is not the final AXIS-STAR brand font. */
export const site = {
  brand: 'AXIS-STAR',
  personalName: 'STAR',
  greeting: { english: 'Hello, I am STAR', chinese: '你好，我是 STAR' },
  description: 'Personal Universe',
  copyright: '© 2026 AXIS-STAR',
  fonts: {
    greeting: "'Amiri', 'LXGW WenKai TC', 'KaiTi', Georgia, serif",
    display: '"Space Grotesk", sans-serif',
    body: '"Space Grotesk", sans-serif',
    label: '"Space Grotesk", sans-serif',
    ui: '"Space Grotesk", sans-serif',
    displayWeight: 600,
    temporary: true,
  },
  profile: {
    // Editable placeholder only. Not displayed as a claim about STAR.
    introduction: '[Replace with STAR’s personal introduction.]',
    introductionIsPlaceholder: true,
  },
  captions: [
    { id: 'earth', title: 'A POINT OF DEPARTURE', text: 'STAR’s personal universe starts here.' },
    { id: 'star', title: 'STAR', text: 'Glad you’re here.' },
    { id: 'galaxy', title: 'TWO PLACES TO EXPLORE', text: 'Overseas Blog. China Blog.' },
    { id: 'axis', title: 'FIND STAR', text: 'Two blogs, one project, four social links.' },
    { id: 'signature', title: 'AXIS-STAR', text: 'Personal Universe · 2026' },
  ],
  assets: {
    primaryLogo: '/assets/axis-primary.png',
    altLogo: '/assets/axis-alt.png',
    wordmark: '/assets/axis-wordmark.png',
  },
  links: [
    { id: 'x', label: 'X', url: 'https://x.com/star_xiao7920', kind: 'social' },
    { id: 'github', label: 'GitHub', url: 'https://github.com/startuo', kind: 'social' },
    { id: 'douyin', label: 'Douyin', url: 'https://v.douyin.com/URQkOW6a_d0/', kind: 'social' },
    { id: 'discord', label: 'Discord', url: 'https://discord.gg/PtujUDxq', kind: 'social' },
    { id: 'blog-1', label: 'OVERSEAS BLOG', url: 'https://axis.1669338073.workers.dev/', kind: 'blog' },
    { id: 'blog-2', label: 'CHINA BLOG', url: 'https://5aefz0rpj-star-0vl490158.maozi.io/', kind: 'blog' },
    { id: 'axis-lexis-menu', label: 'Axis lexis-menu', url: 'https://sxgcskgvj-axisguanwang-gjs9q0158.maozi.io/', kind: 'project' },
  ],
} as const;

export type SiteLink = (typeof site.links)[number];

export function configureTypography(): void {
  document.documentElement.style.setProperty('--font-display', site.fonts.display);
  document.documentElement.style.setProperty('--font-body', site.fonts.body);
  document.documentElement.style.setProperty('--font-label', site.fonts.label);
  document.documentElement.style.setProperty('--font-ui', site.fonts.ui);
}
