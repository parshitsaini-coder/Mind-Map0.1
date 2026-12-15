import { motion } from 'framer-motion'
import { AnimatedNumber } from '../trade-analysis/motionKit'
import { formatSignedAmount, CURRENCY_GROUP_LABEL } from '../../utils/currency'

// Compact stats row for the shared-trades page. Lives INSIDE the sticky header
// (see TradeShareView) so it stays on screen while the cards scroll underneath.
// Phones: one swipeable row of small chips. Wide screens: centred, no scrolling.
export default function ViewerStatsBar({ stats }) {
  const winColor = stats.winRate === null ? 'var(--ta-slate)' : stats.winRate >= 50 ? '#16a34a' : '#dc2626'
  const items = [
    { emoji: '📊', label: 'Total', num: stats.total, color: 'var(--ta-accent)' },
    { emoji: '🟢', label: 'Buy', num: stats.buy, color: '#16a34a' },
    { emoji: '🔴', label: 'Sell', num: stats.sell, color: '#dc2626' },
    { emoji: '🎯', label: 'Win rate', num: stats.winRate, suffix: '%', color: winColor },
    { emoji: '✅', label: 'Target', num: stats.wins, color: '#16a34a' },
    { emoji: '❌', label: 'SL hit', num: stats.slHit, color: '#dc2626' },
    { emoji: '⏳', label: 'Pending', num: stats.pending, color: '#d97706', spin: true },
    ...(stats.pnlGroups.length > 0
      ? stats.pnlGroups.map((g) => ({
          emoji: '💰',
          label: stats.pnlGroups.length > 1 ? `P&L ${CURRENCY_GROUP_LABEL[g.currency]}` : 'P&L',
          text: formatSignedAmount(g.total, g.sampleType),
          color: g.total > 0 ? '#16a34a' : g.total < 0 ? '#dc2626' : 'var(--ta-ink)',
        }))
      : [{ emoji: '💰', label: 'P&L', text: '—', color: 'var(--ta-slate)' }]),
  ]

  return (
    <div className="border-t" style={{ borderColor: 'color-mix(in srgb, var(--ta-slate) 25%, transparent)' }}>
      <div
        className="mx-auto flex max-w-[1400px] snap-x items-center gap-1.5 overflow-x-auto overscroll-x-contain px-2.5 py-1.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(90deg,transparent,#000_10px,#000_calc(100%-26px),transparent)] sm:justify-center sm:gap-2 sm:[mask-image:none]"
      >
        {items.map((it, i) => (
          <motion.div
            key={it.label}
            initial={{ opacity: 0, y: -12, scale: 0.7, filter: 'blur(5px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            transition={{ type: 'spring', stiffness: 460, damping: 22, delay: 0.1 + i * 0.055 }}
            whileHover={{ y: -2, scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            className="relative flex shrink-0 snap-start items-center gap-1.5 overflow-hidden rounded-full border py-1 pl-2 pr-2.5"
            style={{ backgroundColor: 'var(--ta-surface)', borderColor: 'color-mix(in srgb, var(--ta-slate) 55%, transparent)' }}
          >
            {/* one light sweep after the chip lands */}
            <motion.span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 skew-x-[-20deg]"
              style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)' }}
              initial={{ x: '0%' }}
              animate={{ x: '420%' }}
              transition={{ duration: 0.9, delay: 0.5 + i * 0.07, ease: 'easeInOut' }}
            />
            <motion.span
              className="relative text-[13px] leading-none"
              initial={{ rotate: -50, scale: 0 }}
              animate={it.spin ? { rotate: [0, 180, 180, 360], scale: 1 } : { rotate: 0, scale: 1 }}
              transition={
                it.spin
                  ? { rotate: { duration: 3.2, repeat: Infinity, ease: 'easeInOut', delay: 1 }, scale: { type: 'spring', stiffness: 400, damping: 14, delay: 0.2 + i * 0.055 } }
                  : { type: 'spring', stiffness: 400, damping: 14, delay: 0.2 + i * 0.055 }
              }
            >
              {it.emoji}
            </motion.span>
            <span className="relative flex flex-col leading-none">
              <span className="text-[12px] font-extrabold tabular-nums" style={{ color: it.color }}>
                {it.text != null ? (
                  <motion.span key={it.text} initial={{ y: 6, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }} className="inline-block whitespace-nowrap">
                    {it.text}
                  </motion.span>
                ) : it.num == null ? (
                  '—'
                ) : (
                  <>
                    <AnimatedNumber value={it.num} />
                    {it.suffix || ''}
                  </>
                )}
              </span>
              <span className="mt-0.5 whitespace-nowrap text-[7.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--ta-slate)' }}>
                {it.label}
              </span>
            </span>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
