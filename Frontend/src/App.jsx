import { Component } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Navbar from './components/Navbar'
import LiveDashboard from './pages/LiveDashboard'
import Simulator from './pages/Simulator'

class AppErrorBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(e) { return { error: e } }
  render() {
    if (this.state.error) {
      return (
        <div style={{
          minHeight: '100vh', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', gap: '0.75rem',
          background: 'var(--bg)', color: 'var(--text-dim)',
          fontFamily: 'Inter, sans-serif', fontSize: '0.85rem',
        }}>
          <img src="/logo.svg" alt="" style={{ width: 40, opacity: 0.4 }} />
          <div style={{ letterSpacing: '0.1em' }}>Something went wrong</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', maxWidth: 400, textAlign: 'center' }}>
            {this.state.error.message}
          </div>
          <button
            onClick={() => window.location.reload()}
            style={{
              marginTop: '0.5rem', padding: '0.4rem 1rem',
              background: 'var(--orange-dim)', border: '1px solid rgba(249,115,22,0.3)',
              borderRadius: 6, color: 'var(--orange)', cursor: 'pointer', fontSize: '0.78rem',
            }}
          >
            Reload
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <div className="app">
        <Navbar />
        <Routes>
          <Route path="/" element={<Navigate to="/live" replace />} />
          <Route path="/live" element={<LiveDashboard />} />
          <Route path="/simulate" element={<Simulator />} />
        </Routes>
      </div>
    </AppErrorBoundary>
  )
}
