import { useEffect, useState } from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { useAuth } from "../context/AuthContext"
import { API_BASE_URL, parseJsonSafe } from "../config/api"

const Navbar = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { userCurrentData, token, logout } = useAuth()
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    if (!token) return

    let cancelled = false
    const fetchUnread = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/notifications`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) return
        const data = await parseJsonSafe(res)
        if (!cancelled) {
          setUnreadCount(Number(data?.unreadCount || 0))
        }
      } catch {
        // ignore transient errors in navbar badge
      }
    }

    fetchUnread()
    window.addEventListener("notifications-updated", fetchUnread)
    return () => {
      cancelled = true
      window.removeEventListener("notifications-updated", fetchUnread)
    }
  }, [token, location.pathname])

  const displayUnread = token ? unreadCount : 0

  const handleLogout = () => {
    logout()
    navigate("/login")
  }

  return (
   <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-xs">
    <nav aria-label="Main navigation" className="max-w-7xl mx-auto flex justify-between items-center px-6 sm:px-8 py-3.5">
      <Link
        to="/"
        className="text-xl font-bold tracking-tight bg-linear-to-r from-red-800 to-rose-950 bg-clip-text text-transparent"
      >
        Foundera
      </Link>

      <div className="flex gap-6 sm:gap-8 items-center text-[14px] font-medium text-gray-700">
        <Link to="/" className="hover:text-red-800 transition">
          Home
        </Link>

        <Link to="/post" className="hover:text-red-800 transition">
          Post Item
        </Link>

        {!userCurrentData ? (
          <Link to="/login" className="hover:text-red-800 transition">
            Login
          </Link>
        ) : (
          <>
            <Link to="/my-posts" className="hover:text-red-800 transition">
              My Posts
            </Link>

            <Link
              to="/matches"
              aria-label={`Matches (${displayUnread} unread)`}
              className="relative flex items-center gap-1.5 hover:text-red-800 transition"
            >
              <span>Matches</span>
              {displayUnread > 0 && (
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-[11px] font-bold rounded-full bg-red-800 text-white">
                  {displayUnread}
                </span>
              )}
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-1.5 rounded-full text-[13px] font-medium bg-red-800 text-white hover:bg-red-900 transition"
            >
              Logout
            </button>
          </>
        )}
      </div>
    </nav>
   </header>
  )
}

export default Navbar
