// Look shared by the Deep analysis window and its extra sections.
export const EASE = [0.16, 1, 0.3, 1]
// Mixed with the theme's ink, so they read dark on light themes and bright on dark ones.
export const GREEN = 'color-mix(in srgb, #15803d 72%, var(--ta-ink))'
export const RED = 'color-mix(in srgb, #b91c1c 72%, var(--ta-ink))'
export const MUTED = { color: 'var(--ta-ink)' }
export const CARD = { backgroundColor: 'var(--ta-surface)', borderColor: 'color-mix(in srgb, var(--ta-slate) 30%, transparent)' }
// Frosted-glass card, like the Trade Analysis cards. No backdrop blur, so scrolling stays smooth.
export const GLASS = {
  backgroundColor: 'var(--ta-surface)',
  backgroundImage: 'linear-gradient(150deg, var(--lg-sheen, rgba(255,255,255,0.5)) 0%, transparent 42%, transparent 64%, var(--lg-sheen, rgba(255,255,255,0.3)) 100%)',
  borderColor: 'var(--lg-rim, rgba(255,255,255,0.9))',
  boxShadow: 'inset 0 1px 0 var(--lg-spec, #fff), 0 14px 26px -16px rgba(20,30,50,0.55), 0 2px 6px -3px rgba(20,30,50,0.2)',
}
// Green for positive R, red for negative, plain ink for zero / no data.
export const rColor = (v) => (v == null || !Number.isFinite(v) || v === 0 ? 'var(--ta-ink)' : v > 0 ? GREEN : RED)
export const rateColor = (rate) => (rate == null ? 'var(--ta-ink)' : rate >= 50 ? GREEN : RED)
