"use client"

import { Component, type ReactNode, useEffect, useState } from "react"

/*
 * Some browsers and in-app webviews cannot create a WebGL context. The particle
 * canvas throws while it boots, and an uncaught throw from the canvas takes the
 * whole page down with it, so the hero never renders. This guard keeps that
 * failure local: no context, no canvas, everything else still draws.
 */

function hasWebGL() {
  try {
    const canvas = document.createElement("canvas")
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl")
    return Boolean(gl)
  } catch {
    return false
  }
}

class GLErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    // the 3D layer is decoration; a failure here must not reach the page
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function GLGuard({ children }: { children: ReactNode }) {
  const [ok, setOk] = useState(false)

  useEffect(() => {
    setOk(hasWebGL())
  }, [])

  if (!ok) return null

  return <GLErrorBoundary>{children}</GLErrorBoundary>
}
