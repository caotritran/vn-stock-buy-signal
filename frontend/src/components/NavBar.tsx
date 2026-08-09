import { NavLink, useNavigate } from 'react-router-dom'
import { clearToken } from '../lib/auth'
import './NavBar.css'

export default function NavBar() {
  const navigate = useNavigate()

  function handleLogout() {
    clearToken()
    navigate('/login', { replace: true })
  }

  return (
    <nav className="navbar">
      <div className="navbar__brand">VN Stock Buy Signal</div>
      <div className="navbar__links">
        <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
          Watchlist
        </NavLink>
        <NavLink to="/signals" className={({ isActive }) => (isActive ? 'active' : '')}>
          Signal History
        </NavLink>
        <button className="btn btn--secondary btn--small navbar__logout" onClick={handleLogout}>
          Logout
        </button>
      </div>
    </nav>
  )
}
