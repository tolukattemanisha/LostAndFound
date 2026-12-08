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
    if (!token) {
      setUnreadCount(0)
      return
    }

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
  // const handleLogout = () => {
  //   localStorage.removeItem("user")
  //   localStorage.removeItem("token")
  //   setUser(null)
  //   navigate("/login")
  // }

  const handleLogout = () => {
    logout()
    navigate("/login")
  }

  const onClickFoundera = () => navigate("/")

  return (
   <nav className="fixed top-0 left-0 right-0 z-50 w-full flex justify-between items-center px-8 py-3 
    bg-white/40 backdrop-blur-3xl 
    border-b border-white/20 
    shadow-[0_8px_30px_rgba(0,0,0,0.04)]">

      {/* LOGO */}
      <h2
        onClick={onClickFoundera}
        className="text-xl font-bold tracking-tight cursor-pointer bg-linear-to-r from-red-700 to-rose-900 bg-clip-text text-transparent"
      >
        Foundera
      </h2>

      {/* NAV LINKS */}
      <div className="flex gap-8 items-center text-[14px] font-medium text-gray-600">

        <Link to="/" className="relative hover:text-gray-900 transition after:absolute after:left-0 after:-bottom-1 after:h-[1.5px] after:w-0 after:bg-red-500 after:transition-all after:duration-300 hover:after:w-full">
          Home
        </Link>

        <Link to="/post" className="relative hover:text-gray-900 transition after:absolute after:left-0 after:-bottom-1 after:h-[1.5px] after:w-0 after:bg-red-500 after:transition-all after:duration-300 hover:after:w-full">
          Post Item
        </Link>

        {!userCurrentData ? (
          <Link to="/login" className="relative hover:text-gray-900 transition after:absolute after:left-0 after:-bottom-1 after:h-[1.5px] after:w-0 after:bg-red-500 after:transition-all after:duration-300 hover:after:w-full">
            Login
          </Link>
        ) : (
          <>
            <Link to="/my-posts" className="relative hover:text-gray-900 transition after:absolute after:left-0 after:-bottom-1 after:h-[1.5px] after:w-0 after:bg-red-500 after:transition-all after:duration-300 hover:after:w-full">
              My Posts
            </Link>

            <Link
              to="/matches"
              aria-label={`Matches (${unreadCount} unread)`}
              className="relative flex items-center gap-1.5 hover:text-gray-900 transition after:absolute after:left-0 after:-bottom-1 after:h-[1.5px] after:w-0 after:bg-red-500 after:transition-all after:duration-300 hover:after:w-full"
            >
              <span>Matches</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 text-[11px] font-bold rounded-full bg-red-700 text-white">
                  {unreadCount}
                </span>
              )}
            </Link>

            <button
              onClick={handleLogout}
              className="px-4 py-1.5 rounded-full text-[13px] font-medium 
              bg-linear-to-r from-red-600 to-rose-900 text-white 
              shadow-sm hover:shadow-md hover:scale-105 
              transition-all duration-300"
            >
              Logout
            </button>
          </>
        )}
      </div>
    </nav>
  )
}

export default Navbar