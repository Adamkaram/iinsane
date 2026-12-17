"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"

/*
 * Hero line: «stay human» first, then a scramble into the countdown «ii : ii : ii».
 *
 * States
 *  - word:      the original heading, exactly as it was before this change.
 *  - scramble:  every letter churns through junk glyphs and resolves, left to
 *               right, into the countdown line.
 *  - countdown: three colon-separated pairs of i glyphs.
 *
 * The pairs are an odometer, each on its own cadence:
 *   left   -> hours     rolls only when the hour changes
 *   middle -> minutes   rolls only when the minute changes
 *   right  -> seconds   rolls every second
 * Only the pair whose unit changed moves; the other two stay perfectly still.
 * A pair rolls vertically like a counter wheel, in stepped frames, not a blur.
 *
 * The royal green fill is a separate layer: it creeps up each glyph over the
 * four months to the deadline, with a moving water surface on the glyph that is
 * part filled. Filled glyphs do not roll.
 *
 * The transition is driven by the gesture itself, not by page scroll: the hero
 * is one full-height screen, so a phone has nothing to scroll.
 */

const DAY = 24 * 60 * 60 * 1000
const HOUR = 60 * 60 * 1000
const MONTH = 30 * DAY

const START = new Date("2026-12-16T00:00:00Z").getTime()
const DEADLINE = new Date("2027-04-16T00:00:00Z").getTime()

const GLYPHS = 6
const WORD = "stay human"
const COUNTDOWN = "ii : ii : ii"
const SCRAMBLE_CHARS = "i:ii01stayhuman"

const MODE: "glyphs" | "digits-then-glyphs" = "glyphs"

// the original hero held «stay human» for 5.758s after the intro was ready and
// then slid it down over 2s. the count keeps that order exactly: the word holds,
// the descent finishes, and only then does the shuffle start, so the word is
// never churning while it is still travelling.
export const HOLD_MS = 5758
const DESCENT_MS = 2000
const SCRAMBLE_MS = 1250
const THRESHOLD_PX = 10
const FLICK_VELOCITY = 0.25 // px per ms

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
const pad = (n: number) => String(n).padStart(2, "0")

function useNow(intervalMs = 250) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

/**
 * Fires once, on the first downward gesture. Pointer and touch events are
 * listened for on window, so a swipe anywhere on the screen counts; wheel and
 * keyboard cover the desktop, and a real page scroll is a fallback.
 */
function useAdvanceGesture(onTrigger: () => void) {
  const fired = useRef(false)

  useEffect(() => {
    const fire = () => {
      if (fired.current) return
      fired.current = true
      onTrigger()
    }

    let startY: number | null = null
    let startT = 0

    const begin = (y: number) => {
      if (fired.current) return
      startY = y
      startT = Date.now()
    }
    const move = (y: number) => {
      if (fired.current || startY === null) return
      const dy = startY - y
      const dt = Math.max(1, Date.now() - startT)
      if (dy > THRESHOLD_PX || dy / dt > FLICK_VELOCITY) fire()
    }
    const end = () => {
      startY = null
    }

    const onPointerDown = (e: PointerEvent) => begin(e.clientY)
    const onPointerMove = (e: PointerEvent) => move(e.clientY)
    const onTouchStart = (e: TouchEvent) => begin(e.touches[0]?.clientY ?? 0)
    const onTouchMove = (e: TouchEvent) => move(e.touches[0]?.clientY ?? 0)
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 2) fire()
    }
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) fire()
    }
    const onScroll = () => {
      if (window.scrollY > 8) fire()
    }

    window.addEventListener("pointerdown", onPointerDown, { passive: true })
    window.addEventListener("pointermove", onPointerMove, { passive: true })
    window.addEventListener("pointerup", end, { passive: true })
    window.addEventListener("touchstart", onTouchStart, { passive: true })
    window.addEventListener("touchmove", onTouchMove, { passive: true })
    window.addEventListener("touchend", end, { passive: true })
    window.addEventListener("wheel", onWheel, { passive: true })
    window.addEventListener("keydown", onKey)
    window.addEventListener("scroll", onScroll, { passive: true })

    return () => {
      window.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("pointerup", end)
      window.removeEventListener("touchstart", onTouchStart)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("touchend", end)
      window.removeEventListener("wheel", onWheel)
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("scroll", onScroll)
    }
  }, [onTrigger])
}

/** Resolves text into its target, one character at a time, through junk glyphs. */
function useScramble(target: string, running: boolean, duration = 1100) {
  const [text, setText] = useState(target)

  useEffect(() => {
    if (!running) return
    const started = Date.now()
    let raf = 0

    const tick = () => {
      const elapsed = Date.now() - started
      const progress = clamp(elapsed / duration)
      const resolved = Math.floor(progress * target.length)
      let next = ""
      for (let i = 0; i < target.length; i++) {
        const ch = target[i]
        if (ch === " ") {
          next += " "
          continue
        }
        if (i < resolved || progress >= 1) next += ch
        else next += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
      }
      setText(next)
      if (progress < 1) raf = window.requestAnimationFrame(tick)
      else setText(target)
    }

    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [running, target, duration])

  return text
}

function Glyph({
  fill,
  tick,
  index,
}: {
  fill: number
  tick: number
  index: number
}) {
  const filled = clamp(fill)
  const empty = filled < 0.02
  const full = filled > 0.98

  return (
    <span
      className={`cd-glyph${empty ? " cd-glyph--empty" : ""}${full ? " cd-glyph--full" : ""}`}
      style={
        {
          "--fill": `${(1 - filled) * 100}%`,
          "--delay": `${index * 0.22}s`,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      {empty ? (
        // a counter wheel: two glyphs stacked in a window, one leaving upward
        // while the next arrives from below, on a smooth continuous curve
        <span key={tick} className="cd-wheel" data-tick={tick}>
          <span className="cd-wheel-cell">i</span>
          <span className="cd-wheel-cell">i</span>
        </span>
      ) : (
        <span className="cd-glyph-ghost" data-tick={tick}>
          i
        </span>
      )}
      <span className="cd-glyph-ink">i</span>
    </span>
  )
}

type Phase = "word" | "descend" | "scramble" | "countdown"

export function Countdown({
  word,
  onPhase,
  descentStarted,
  onAdvance,
}: {
  word?: React.ReactNode
  onPhase?: (phase: Phase) => void
  /** true once the hero has begun sliding the word down; the count follows it */
  descentStarted?: boolean
  /** a tap, swipe or key press starts the descent early */
  onAdvance?: () => void
}) {
  const now = useNow(250)
  const [phase, setPhase] = useState<Phase>("word")

  // deep link for screenshots and QA: #countdown starts on the counter
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#countdown") {
      setPhase("countdown")
    }
  }, [])

  // the descent is the hero's: it starts the slide at HOLD_MS, and the count
  // only moves on when that slide is actually under way
  useEffect(() => {
    if (!descentStarted) return
    setPhase((p) => (p === "word" ? "descend" : p))
  }, [descentStarted])

  // a tap, swipe or key press just gets there sooner
  useAdvanceGesture(() => onAdvance?.())

  const scrambled = useScramble(COUNTDOWN, phase === "scramble")

  useEffect(() => {
    onPhase?.(phase)
  }, [phase, onPhase])

  // the shuffle waits for the descent to land, then hands over to the counter
  useEffect(() => {
    if (phase === "descend") {
      const id = window.setTimeout(() => setPhase("scramble"), DESCENT_MS)
      return () => window.clearTimeout(id)
    }
    if (phase === "scramble") {
      const id = window.setTimeout(() => setPhase("countdown"), SCRAMBLE_MS)
      return () => window.clearTimeout(id)
    }
    return
  }, [phase])

  const current = now ?? START
  const remaining = Math.max(0, DEADLINE - current)

  const months = Math.floor(remaining / MONTH)
  const days = Math.floor((remaining % MONTH) / DAY)
  const hours = Math.floor((remaining % DAY) / HOUR)
  const minutes = Math.floor((remaining / 60000) % 60)
  const seconds = Math.floor((remaining / 1000) % 60)

  // the water rises inside the glyph: a visible climb as the counter starts,
  // then a slow slosh that keeps the surface alive, on top of the creep that
  // carries the level into the following glyphs over the months
  const START_FILL = 0.06
  const RISE_TO = 0.62
  const RISE_MS = 2200
  const [level, setLevel] = useState(START_FILL)
  const mounted = useRef(Date.now())

  useEffect(() => {
    if (phase !== "countdown") return
    const started = performance.now()
    let raf = 0
    const tick = () => {
      const elapsed = performance.now() - started
      const rise = clamp(elapsed / RISE_MS)
      const eased = 1 - Math.pow(1 - rise, 3)
      const slosh = rise >= 1 ? 0.03 * Math.sin(elapsed / 820) : 0
      setLevel(START_FILL + eased * (RISE_TO - START_FILL) + slosh)
      raf = window.requestAnimationFrame(tick)
    }
    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [phase])

  const creep = clamp((current - mounted.current) / (DEADLINE - mounted.current)) * (GLYPHS - 1)
  const filled = level + creep
  const fillFor = (index: number) => clamp(filled - index)

  const swap = { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const }
  return (
    <div
      className="cd"
      role="timer"
      aria-label={`${months} months, ${days} days, ${hours} hours remaining`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {(phase === "word" || phase === "descend") && (
          <motion.div
            key="word"
            initial={{ y: 0, opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 72, opacity: 0 }}
            transition={swap}
          >
            {word ?? <h1 className="cd-word">{WORD}</h1>}
          </motion.div>
        )}

        {phase === "scramble" && (
          <motion.div
            key="scramble"
            className="cd-scramble"
            style={{ fontFamily: "Ather, serif" }}
            initial={{ y: -26, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 72, opacity: 0 }}
            transition={swap}
          >
            {scrambled}
          </motion.div>
        )}

        {phase === "countdown" && (
          <motion.div
            key="countdown"
            className="cd-letters"
            initial={{ y: -26, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={swap}
          >
          {MODE === "digits-then-glyphs" ? (
            <>
              <span>{pad(months)}</span>
              <span className="cd-sep">:</span>
              <span>{pad(days)}</span>
              <span className="cd-sep">:</span>
              <span>{pad(hours)}</span>
            </>
          ) : (
            <>
              <span className="cd-pair" data-unit="hours">
                <Glyph fill={fillFor(0)} tick={hours} index={0} />
                <Glyph fill={fillFor(1)} tick={hours} index={1} />
              </span>
              <span className="cd-sep">:</span>
              <span className="cd-pair" data-unit="minutes">
                <Glyph fill={fillFor(2)} tick={minutes} index={2} />
                <Glyph fill={fillFor(3)} tick={minutes} index={3} />
              </span>
              <span className="cd-sep">:</span>
              <span className="cd-pair" data-unit="seconds">
                <Glyph fill={fillFor(4)} tick={seconds} index={4} />
                <Glyph fill={fillFor(5)} tick={seconds} index={5} />
              </span>
            </>
          )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* global: the glyph markup lives in a child component, so scoped styles would not reach it */}
      <style jsx global>{`
        .cd {
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          line-height: 1;
          letter-spacing: -0.02em;
          color: #f5f5f5;
          user-select: none;
          text-align: center;
        }

        .cd-word,
        .cd-scramble {
          font-size: clamp(3rem, 12vw, 5.5rem);
          font-weight: 400;
          letter-spacing: -0.02em;
          line-height: 1.1;
          white-space: nowrap;
          /* the card is gone, so the text carries its own shadow */
          text-shadow: 0 2px 26px rgba(0, 0, 0, 0.7), 0 0 10px rgba(0, 0, 0, 0.45);
        }

        .cd-scramble {
          color: rgba(214, 214, 214, 0.85);
          text-shadow: none;
        }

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
          transform: translateY(-0.06em);
          font-family: "Helvetica Neue", Inter, "Segoe UI", system-ui, sans-serif;
        }

        .cd-pair {
          display: inline-flex;
          gap: 0.05em;
        }

        .cd-glyph {
          position: relative;
          display: inline-block;
          width: 0.3em;
          height: 1em;
          overflow: hidden;
          font-family: "Helvetica Neue", Inter, "Segoe UI", system-ui, -apple-system, Arial, sans-serif;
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
          font-weight: 800;
        }

        .cd-glyph-ghost {
          color: transparent;
          -webkit-text-stroke: 1.6px rgba(210, 210, 210, 0.5);
          text-shadow: 0 2px 18px rgba(0, 0, 0, 0.6);
        }

        /* the counter wheel: a window two glyphs tall, rolling one glyph per tick */
        .cd-wheel {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          animation: cd-wheel-roll 620ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }

        .cd-wheel-cell {
          height: 1em;
          flex: 0 0 1em;
          display: flex;
          align-items: flex-end;
          justify-content: center;
          font-size: 1em;
          line-height: 1;
          font-weight: 800;
          color: transparent;
          -webkit-text-stroke: 1.6px rgba(210, 210, 210, 0.5);
          text-shadow: 0 2px 18px rgba(0, 0, 0, 0.6);
        }

        .cd-glyph-ink {
          /* water, taken from zahw's slideWave: one repeating SVG wave drawn at
             200% and slid by exactly one period, twice, over the same body.
             background-clip:text keeps all of it inside the letterform. */
          background-color: rgba(138, 138, 138, 0.92);
          background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='12' viewBox='0 0 44 12'%3E%3Cpath d='M0 6 Q11 2 22 6 Q33 10 44 6 L44 12 L0 12 Z' fill='%23d2d2d2'/%3E%3C/svg%3E"),
            url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='12' viewBox='0 0 44 12'%3E%3Cpath d='M0 6 Q11 4 22 6 Q33 8 44 6 L44 12 L0 12 Z' fill='%23b4b4b4' fill-opacity='0.4'/%3E%3C/svg%3E");
          background-repeat: repeat-x, repeat-x;
          background-size: 44px 12px, 44px 12px;
          background-position-x: 0px, -22px;
          background-position-y: calc(var(--fill) - 7px), calc(var(--fill) - 9px);
          background-clip: text;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          clip-path: inset(var(--fill) 0 0 0);
          transform-origin: 50% 100%;
          /* the fill inflates from the bottom exactly like the active pill in
             zahw's LineInflateTabs: 0.08 -> 1, 0.26s, 0.14s delay, [0.22,1,0.36,1];
             the slow level rise and the wave keep running underneath it */
          animation: cd-inflate 0.26s cubic-bezier(0.22, 1, 0.36, 1) 0.14s both,
            cd-wave-slide 2.1s linear infinite, cd-wave-bob 4.8s ease-in-out infinite;
          animation-delay: 0.14s, var(--delay), var(--delay);
        }

        @keyframes cd-inflate {
          from {
            transform: scaleY(0.08);
          }
          to {
            transform: scaleY(1);
          }
        }

        @keyframes cd-wheel-roll {
          0% {
            transform: translateY(0);
          }
          100% {
            transform: translateY(-1em);
          }
        }

        /* the water: two highlights drifting along the fill line, both clipped
           to the glyph shape by background-clip:text, so the level rises inside
           the letterform and never draws a line under it */
        /* slideWave, from zahw: a wave drawn twice as wide, slid by exactly one
           period so the loop has no seam. Two layers, the pale one behind. */
        @keyframes cd-wave-slide {
          0% {
            background-position-x: 0px, -22px;
          }
          100% {
            background-position-x: -44px, -66px;
          }
        }

        /* waveSlosh, from zahw: the whole body rocks instead of drifting, so the
           surface reads as water shaken in a glass. Here it moves the waterline
           itself, since the wave is clipped to the letterform. */
        @keyframes cd-wave-bob {
          0%,
          50%,
          100% {
            background-position-y: calc(var(--fill) - 7px), calc(var(--fill) - 9px);
          }
          20% {
            background-position-y: calc(var(--fill) - 8.8px), calc(var(--fill) - 10.8px);
          }
          80% {
            background-position-y: calc(var(--fill) - 5.2px), calc(var(--fill) - 7.2px);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .cd-glyph-ink,
          .cd-wheel {
            animation: none;
          }
        }

        @media (max-width: 640px) {
          .cd-word,
          .cd-scramble,
          .cd-letters {
            font-size: clamp(2.5rem, 13vw, 4rem);
          }
        }
      `}</style>
    </div>
  )
}
