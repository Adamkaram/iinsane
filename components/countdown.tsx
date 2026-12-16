"use client"

import { useEffect, useRef, useState } from "react"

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

const AUTO_ADVANCE_MS = 1800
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
      {!empty && !full && (
        <>
          <span className="cd-glyph-surface" style={{ bottom: `${filled * 100}%` }} />
          <span className="cd-glyph-meniscus" style={{ bottom: `${filled * 100}%` }} />
        </>
      )}
    </span>
  )
}

export function Countdown({ word }: { word?: React.ReactNode }) {
  const now = useNow(250)
  const [phase, setPhase] = useState<"word" | "scramble" | "countdown">("word")

  // deep link for screenshots and QA: #countdown starts on the counter
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hash === "#countdown") {
      setPhase("countdown")
    }
  }, [])

  // the counter runs on its own: no scroll, no touch, nothing to discover
  useEffect(() => {
    const id = window.setTimeout(() => setPhase((p) => (p === "word" ? "scramble" : p)), AUTO_ADVANCE_MS)
    return () => window.clearTimeout(id)
  }, [])

  // a tap, swipe or key press just gets there sooner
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
  const minutes = Math.floor((remaining / 60000) % 60)
  const seconds = Math.floor((remaining / 1000) % 60)

  const progress = clamp((current - START) / (DEADLINE - START))
  const filled = 1 + progress * (GLYPHS - 1)
  const fillFor = (index: number) => clamp(filled - index)

  return (
    <div
      className="cd"
      role="timer"
      aria-label={`${months} months, ${days} days, ${hours} hours remaining`}
    >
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
          color: #ffd6d2;
          text-shadow: 0 0 24px rgba(224, 27, 27, 0.5);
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
          color: rgba(255, 255, 255, 0.9);
          -webkit-text-stroke: 1px rgba(255, 255, 255, 0.55);
        }

        /* the counter wheel: a window two glyphs tall, rolling one glyph per tick */
        .cd-wheel {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          animation: cd-wheel-roll 620ms cubic-bezier(0.22, 1, 0.36, 1) both;
          -webkit-mask-image: linear-gradient(
            to bottom,
            transparent 0%,
            #000 18%,
            #000 82%,
            transparent 100%
          );
          mask-image: linear-gradient(
            to bottom,
            transparent 0%,
            #000 18%,
            #000 82%,
            transparent 100%
          );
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
          color: rgba(255, 255, 255, 0.92);
          -webkit-text-stroke: 1px rgba(255, 255, 255, 0.55);
        }

        .cd-glyph-ink {
          background: linear-gradient(180deg, #ff6a5e 0%, #e01b1b 45%, #7d0c0c 100%);
          background-clip: text;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          filter: drop-shadow(0 0 18px rgba(224, 27, 27, 0.55));
          clip-path: inset(var(--fill) 0 0 0);
          animation: cd-liquid 5.2s ease-in-out infinite;
          animation-delay: var(--delay);
        }

        /* the water line: a soft bulging lens that bobs and breathes, not a bar */
        .cd-glyph-surface {
          position: absolute;
          left: -14%;
          width: 128%;
          height: 7px;
          border-radius: 50% 50% 45% 45% / 70% 70% 30% 30%;
          background: radial-gradient(
            60% 100% at 50% 40%,
            rgba(255, 214, 210, 0.95) 0%,
            rgba(255, 96, 84, 0.85) 45%,
            rgba(200, 20, 20, 0) 100%
          );
          filter: blur(0.4px);
          box-shadow: 0 0 16px rgba(255, 70, 60, 0.75);
          animation: cd-wave 5.2s ease-in-out infinite;
          animation-delay: var(--delay);
          pointer-events: none;
        }

        /* meniscus: the thin bright line where liquid meets glass */
        .cd-glyph-meniscus {
          position: absolute;
          left: -6%;
          width: 112%;
          height: 1.5px;
          border-radius: 50%;
          background: linear-gradient(
            90deg,
            rgba(255, 255, 255, 0) 0%,
            rgba(255, 236, 234, 0.95) 50%,
            rgba(255, 255, 255, 0) 100%
          );
          opacity: 0.85;
          animation: cd-meniscus 5.2s ease-in-out infinite;
          animation-delay: var(--delay);
          pointer-events: none;
        }

        @keyframes cd-wheel-roll {
          0% {
            transform: translateY(0);
          }
          100% {
            transform: translateY(-1em);
          }
        }

        @keyframes cd-wave {
          0%,
          100% {
            transform: translateY(-0.6px) scaleX(0.94) scaleY(0.85);
            opacity: 0.85;
          }
          35% {
            transform: translateY(0.7px) scaleX(1.05) scaleY(1.1);
            opacity: 1;
          }
          70% {
            transform: translateY(-0.2px) scaleX(0.98) scaleY(0.95);
            opacity: 0.92;
          }
        }

        @keyframes cd-meniscus {
          0%,
          100% {
            transform: translateY(-2.2px) scaleX(0.9);
            opacity: 0.55;
          }
          40% {
            transform: translateY(-2.8px) scaleX(1);
            opacity: 0.9;
          }
          70% {
            transform: translateY(-1.8px) scaleX(0.95);
            opacity: 0.7;
          }
        }

        @keyframes cd-liquid {
          0%,
          100% {
            clip-path: inset(calc(var(--fill) + 2.6%) 0 0 0);
          }
          50% {
            clip-path: inset(calc(var(--fill) - 2.6%) 0 0 0);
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

        @media (prefers-reduced-motion: reduce) {
          .cd-glyph-ink,
          .cd-glyph-surface,
          .cd-glyph-meniscus,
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
