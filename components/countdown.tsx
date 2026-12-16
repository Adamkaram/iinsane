"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"

/*
 * The hero line, replacing the old "stay human" heading.
 *
 * Three colon-separated groups. Each group is a pair of large, bold "i"
 * glyphs, and every glyph is a vessel: it fills from the bottom up with royal
 * green as the remaining time shrinks. The fill is spread across the six
 * glyphs, so the first one is already full today and the last one fills only
 * at the deadline.
 *
 * MODE switches between the two readings of the brief:
 *   "glyphs"             -> «ii : ii : ii» from the first frame
 *   "digits-then-glyphs" -> months : days : hours for a beat, then the flip
 */

const DAY = 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000
const MONTH = 30 * DAY

const START = new Date("2026-12-16T00:00:00Z").getTime()
const DEADLINE = new Date("2027-04-16T00:00:00Z").getTime()

const GLYPHS = 6
const FLIP_AFTER_MS = 4000

const MODE: "glyphs" | "digits-then-glyphs" = "glyphs"

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<number | null>(null)

  useEffect(() => {
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])

  return now
}

const pad = (n: number) => String(n).padStart(2, "0")

function Glyph({ fill }: { fill: number }) {
  const filled = clamp(fill)
  return (
    <span className="cd-glyph" aria-hidden="true">
      <span className="cd-glyph-ghost">i</span>
      <span
        className="cd-glyph-ink"
        style={{ clipPath: `inset(${(1 - filled) * 100}% 0 0 0)` }}
      >
        i
      </span>
    </span>
  )
}

export function Countdown() {
  const now = useNow(1000)
  const [flipped, setFlipped] = useState(MODE === "glyphs")

  useEffect(() => {
    if (MODE === "glyphs") return
    const id = window.setTimeout(() => setFlipped(true), FLIP_AFTER_MS)
    return () => window.clearTimeout(id)
  }, [])

  const current = now ?? START
  const remaining = Math.max(0, DEADLINE - current)
  const months = Math.floor(remaining / MONTH)
  const days = Math.floor((remaining % MONTH) / DAY)
  const hours = Math.floor((remaining % DAY) / HOUR)

  const progress = clamp((current - START) / (DEADLINE - START))
  const filled = 1 + progress * (GLYPHS - 1)
  const fillFor = (index: number) => clamp(filled - index)

  return (
    <div
      className="cd"
      role="timer"
      aria-live="off"
      aria-label={`${months} months, ${days} days, ${hours} hours remaining`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {!flipped ? (
          <motion.div
            key="numbers"
            className="cd-numbers"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8, transition: { duration: 0.35 } }}
            transition={{ duration: 0.5 }}
          >
            <span>{pad(months)}</span>
            <span className="cd-sep">:</span>
            <span>{pad(days)}</span>
            <span className="cd-sep">:</span>
            <span>{pad(hours)}</span>
          </motion.div>
        ) : (
          <motion.div
            key="letters"
            className="cd-letters"
            initial={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          >
            <span className="cd-pair">
              <Glyph fill={fillFor(0)} />
              <Glyph fill={fillFor(1)} />
            </span>
            <span className="cd-sep">:</span>
            <span className="cd-pair">
              <Glyph fill={fillFor(2)} />
              <Glyph fill={fillFor(3)} />
            </span>
            <span className="cd-sep">:</span>
            <span className="cd-pair">
              <Glyph fill={fillFor(4)} />
              <Glyph fill={fillFor(5)} />
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* global: the glyph markup lives in a child component, so scoped styles would not reach it */}
      <style jsx global>{`
        .cd {
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: "Helvetica Neue", Inter, "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
          font-weight: 800;
          line-height: 1;
          letter-spacing: -0.02em;
          color: #f5f5f5;
          user-select: none;
        }

        .cd-numbers,
        .cd-letters {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.14em;
          font-size: clamp(2.75rem, 12vw, 5rem);
          font-variant-numeric: tabular-nums;
        }

        .cd-sep {
          opacity: 0.4;
          transform: translateY(-0.08em);
        }

        .cd-pair {
          display: inline-flex;
          gap: 0.04em;
        }

        .cd-glyph {
          position: relative;
          display: inline-block;
          width: 0.3em;
          height: 1em;
          font-weight: 800;
        }

        .cd-glyph-ghost,
        .cd-glyph-ink {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          font-size: 1em;
          line-height: 1;
          font-weight: 700;
        }

        .cd-glyph-ghost {
          color: rgba(255, 255, 255, 0.16);
          -webkit-text-stroke: 1px rgba(255, 255, 255, 0.3);
        }

        .cd-glyph-ink {
          background: linear-gradient(180deg, #1fbf6b 0%, #0f7a3d 60%, #0a3324 100%);
          background-clip: text;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          filter: drop-shadow(0 0 18px rgba(31, 191, 107, 0.4));
          transition: clip-path 1.2s ease;
        }

        @media (max-width: 640px) {
          .cd-numbers,
          .cd-letters {
            font-size: clamp(2.5rem, 11vw, 4rem);
          }
        }
      `}</style>
    </div>
  )
}
