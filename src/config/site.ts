/** Replace the display family here when the final brand font is supplied. */
export const site = {
  brand: 'AXIS-STAR',
  personalName: 'STAR',
  description: 'Personal Universe',
  copyright: '© 2026 AXIS-STAR',
  fonts: {
    display: 'Arial, Helvetica, sans-serif',
    ui: 'Arial, Helvetica, sans-serif',
  },
  assets: {
    primaryLogo: '/assets/axis-primary.png',
    altLogo: '/assets/axis-alt.png',
    wordmark: '/assets/axis-wordmark.png',
  },
  links: [
    { id: 'x', label: 'X', url: 'https://x.com/star_xiao7920', kind: 'social' },
    { id: 'github', label: 'GITHUB', url: 'https://github.com/startuo', kind: 'social' },
    { id: 'douyin', label: 'DOUYIN', url: 'https://v.douyin.com/URQkOW6a_d0/', kind: 'social' },
    { id: 'discord', label: 'DISCORD', url: 'https://discord.gg/PtujUDxq', kind: 'social' },
    { id: 'blog-1', label: 'BLOG 01', url: 'https://axis.1669338073.workers.dev/', kind: 'blog' },
    { id: 'blog-2', label: 'BLOG 02', url: 'https://5aefz0rpj-star-0vl490158.maozi.io/', kind: 'blog' },
    { id: 'axis-lexis-menu', label: 'AXIS LEXIS-MENU', url: 'https://sxgcskgvj-axisguanwang-gjs9q0158.maozi.io/', kind: 'project' },
  ],
} as const;

export type SiteLink = (typeof site.links)[number];

export function configureTypography(): void {
  document.documentElement.style.setProperty('--font-display', site.fonts.display);
  document.documentElement.style.setProperty('--font-ui', site.fonts.ui);
}
