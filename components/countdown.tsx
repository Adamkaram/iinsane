"use client"

import { useEffect, useMemo, useRef, useState } from "react"

/*
 * Hero line: «stay human» first, then a scramble into the countdown «ii : ii : ii».
 *
 * States
 *  - word:      the original heading, exactly as it was before this change.
 *  - scramble:  every letter churns through junk glyphs and resolves, left to
 *               right, into the countdown line.
 *  - countdown: three colon-separated pairs of i glyphs. Each glyph is a glass:
 *               filled from the bottom with royal green, with a moving surface.
 *               Empty glyphs idle up and down like a rolling counter.
 *
 * The transition fires on the first downward scroll (or wheel / swipe, since the
 * hero itself does not scroll). MODE switches the countdown between the glyph
 * line and digits-then-glyphs.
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

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n))
const pad = (n: number) => String(n).padStart(2, "0")

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

/**
 * Fires once, on the first downward gesture. The hero is a single full-height
 * screen with nothing to scroll, so on a phone there is no scroll event to
 * listen for: the gesture itself has to drive it. Pointer events cover touch
 * and mouse, touch events are kept for older mobile browsers, and wheel and
 * keyboard cover the desktop. A slow drag past THRESHOLD_PX or a quick flick
 * both count.
 */
const THRESHOLD_PX = 10
const FLICK_VELOCITY = 0.25 // px per ms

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

    // pointer events: touch, pen and mouse in one path
    const onPointerDown = (e: PointerEvent) => begin(e.clientY)
    const onPointerMove = (e: PointerEvent) => move(e.clientY)
    const onPointerUp = () => end()

    // touch events: some mobile browsers still do not emit pointermove reliably
    const onTouchStart = (e: TouchEvent) => begin(e.touches[0]?.clientY ?? 0)
    const onTouchMove = (e: TouchEvent) => move(e.touches[0]?.clientY ?? 0)
    const onTouchEnd = () => end()

    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 2) fire()
    }
    const onKey = (e: KeyboardEvent) => {
      if (["ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) fire()
    }
    const onScroll = () => {
      if (window.scrollY > 8) fire()
    }

    // window, so a swipe anywhere on the screen counts, not only on the text
    const target: Window = window
    target.addEventListener("pointerdown", onPointerDown as EventListener, { passive: true })
    target.addEventListener("pointermove", onPointerMove as EventListener, { passive: true })
    target.addEventListener("pointerup", onPointerUp as EventListener, { passive: true })
    target.addEventListener("touchstart", onTouchStart as EventListener, { passive: true })
    target.addEventListener("touchmove", onTouchMove as EventListener, { passive: true })
    target.addEventListener("touchend", onTouchEnd as EventListener, { passive: true })
    window.addEventListener("wheel", onWheel, { passive: true })
    window.addEventListener("keydown", onKey)
    window.addEventListener("scroll", onScroll, { passive: true })

    return () => {
      target.removeEventListener("pointerdown", onPointerDown as EventListener)
      target.removeEventListener("pointermove", onPointerMove as EventListener)
      target.removeEventListener("pointerup", onPointerUp as EventListener)
      target.removeEventListener("touchstart", onTouchStart as EventListener)
      target.removeEventListener("touchmove", onTouchMove as EventListener)
      target.removeEventListener("touchend", onTouchEnd as EventListener)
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
        if (i < resolved || progress >= 1) {
          next += ch
        } else {
          next += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)]
        }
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
  index,
}: {
  fill: number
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
      <span className="cd-glyph-ghost">i</span>
      <span className="cd-glyph-ink">i</span>
      {!empty && !full && (
        <span className="cd-glyph-surface" style={{ bottom: `${filled * 100}%` }} />
      )}
    </span>
  )
}

export function Countdown({ word }: { word?: React.ReactNode }) {
  const now = useNow(1000)
  const [phase, setPhase] = useState<"word" | "scramble" | "countdown">("word")

  useAdvanceGesture(() => setPhase((p) => (p === "word" ? "scramble" : p)))

  const scrambled = useScramble(COUNTDOWN, phase === "scramble")

  useEffect(() => {
    if (phase !== "scramble") return
    const id = window.setTimeout(() => setPhase("countdown"), 1250)
    return () => window.clearTimeout(id)
  }, [phase])

  const current = now ?? START
  const remaining = Math.max(0, DEADLINE - current)
  const months = Math.floor(remaining / MONTH)
  const days = Math.floor((remaining % MONTH) / DAY)
  const hours = Math.floor((remaining % DAY) / HOUR)

  const progress = clamp((current - START) / (DEADLINE - START))
  const filled = 1 + progress * (GLYPHS - 1)
  const fillFor = (index: number) => clamp(filled - index)

  const label = useMemo(
    () => `${months} months, ${days} days, ${hours} hours remaining`,
    [months, days, hours],
  )

  return (
    <div className="cd" role="timer" aria-label={label}>
      {phase === "word" && (word ?? <h1 className="cd-word">{WORD}</h1>)}

      {phase === "scramble" && (
        <div className="cd-scramble" style={{ fontFamily: "Ather, serif" }}>
          {scrambled}
        </div>
      )}

      {phase === "countdown" && (
        <div className="cd-letters">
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
              <span className="cd-pair">
                <Glyph fill={fillFor(0)} index={0} />
                <Glyph fill={fillFor(1)} index={1} />
              </span>
              <span className="cd-sep">:</span>
              <span className="cd-pair">
                <Glyph fill={fillFor(2)} index={2} />
                <Glyph fill={fillFor(3)} index={3} />
              </span>
              <span className="cd-sep">:</span>
              <span className="cd-pair">
                <Glyph fill={fillFor(4)} index={4} />
                <Glyph fill={fillFor(5)} index={5} />
              </span>
            </>
          )}
        </div>
      )}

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
        }

        .cd-scramble {
          color: #9ef7c4;
          text-shadow: 0 0 24px rgba(31, 191, 107, 0.45);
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
          color: rgba(255, 255, 255, 0.14);
          -webkit-text-stroke: 1px rgba(255, 255, 255, 0.3);
        }

        /* empty glyphs idle up and down, like a counter that is still rolling */
        .cd-glyph--empty .cd-glyph-ghost {
          animation: cd-odometer 2.6s cubic-bezier(0.45, 0, 0.55, 1) infinite;
          animation-delay: var(--delay);
        }

        .cd-glyph-ink {
          background: linear-gradient(180deg, #34d97f 0%, #17a34a 45%, #0b5c2f 100%);
          background-clip: text;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          filter: drop-shadow(0 0 16px rgba(31, 191, 107, 0.45));
          clip-path: inset(var(--fill) 0 0 0);
          animation: cd-liquid 3.8s ease-in-out infinite;
          animation-delay: var(--delay);
        }

        /* the water surface: a bright line riding the fill level */
        .cd-glyph-surface {
          position: absolute;
          left: -8%;
          width: 116%;
          height: 2px;
          border-radius: 2px;
          background: linear-gradient(
            90deg,
            rgba(52, 217, 127, 0),
            rgba(120, 255, 190, 0.95),
            rgba(52, 217, 127, 0)
          );
          box-shadow: 0 0 14px rgba(52, 217, 127, 0.85);
          animation: cd-surface 3.8s ease-in-out infinite;
          animation-delay: var(--delay);
          pointer-events: none;
        }

        @keyframes cd-liquid {
          0%,
          100% {
            clip-path: inset(calc(var(--fill) + 1.8%) 0 0 0);
          }
          50% {
            clip-path: inset(calc(var(--fill) - 1.8%) 0 0 0);
          }
        }

        @keyframes cd-surface {
          0%,
          100% {
            transform: translateY(-0.9px) scaleX(0.96);
            opacity: 0.85;
          }
          50% {
            transform: translateY(0.9px) scaleX(1.02);
            opacity: 1;
          }
        }

        @keyframes cd-odometer {
          0%,
          100% {
            transform: translateY(0);
            opacity: 0.55;
          }
          50% {
            transform: translateY(-0.06em);
            opacity: 0.95;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .cd-glyph-ink,
          .cd-glyph-surface,
          .cd-glyph--empty .cd-glyph-ghost {
            animation: none;
          }
        }

        @media (max-width: 640px) {
          .cd-word,
          .cd-scramble {
            font-size: clamp(2.5rem, 13vw, 4rem);
          }
          .cd-letters {
            font-size: clamp(2.5rem, 13vw, 4rem);
          }
        }
      `}</style>
    </div>
  )
}
