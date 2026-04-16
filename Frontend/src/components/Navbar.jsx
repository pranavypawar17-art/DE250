import { NavLink } from 'react-router-dom'

export default function Navbar() {
  return (
    <nav className="navbar">
      <NavLink to="/" className="nav-brand">
        <img src="/logo.svg" alt="Enervated" className="nav-brand-logo" />
        <span className="nav-brand-text">Enervated</span>
      </NavLink>

      <div className="nav-tabs">
        <NavLink
          to="/live"
          className={({ isActive }) => `nav-tab${isActive ? ' active' : ''}`}
        >
          Real-time Monitoring
        </NavLink>
        <NavLink
          to="/simulate"
          className={({ isActive }) => `nav-tab${isActive ? ' active' : ''}`}
        >
          Simulator
        </NavLink>
      </div>
    </nav>
  )
}
