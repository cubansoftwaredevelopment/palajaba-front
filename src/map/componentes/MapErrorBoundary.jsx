import { Component } from 'react'

export function MapUnavailable({ className = '' }) {
  return (
    <p className={`flex min-h-24 items-center justify-center px-4 text-center text-xs leading-relaxed text-brand-carmelita ${className}`}>
      Este navegador no puede mostrar el mapa.
    </p>
  )
}

export class MapErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) return <MapUnavailable />
    return this.props.children
  }
}
