import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { useAuth } from "../context/useAuth"
import { API_BASE_URL, parseJsonSafe } from "../config/api"

const LoginPage = () => {
  const navigate = useNavigate()
  const { login } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState("")

  const handleLogin = async (e) => {
    e.preventDefault()
    if (isSubmitting) return
    setError("")
    setIsSubmitting(true)

    try {
      const res = await fetch(`${API_BASE_URL}/users/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password
        })
      })

      const data = await parseJsonSafe(res)

      if (!res.ok) {
        setError(data.message || "Login failed")
        return
      }

      if (!data.token || !data.loggedInUser) {
        setError("Invalid login response from server")
        return
      }

      login(data.token, data.loggedInUser)
      navigate("/")

    } catch (err) {
      console.error(err)
      setError("Cannot connect to backend server. Please verify the API URL.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#FAFAFA] flex items-center justify-center px-4 py-12">
      <div className="bg-white w-full max-w-sm p-8 rounded-2xl shadow-[0_20px_60px_rgba(0,0,0,0.08)] border border-gray-200">
        <h1 className="text-xl font-semibold text-center text-gray-900 mb-6">
          Login
        </h1>

        {error && (
          <p role="alert" aria-live="assertive" className="text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm mb-4 text-center">
            {error}
          </p>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-gray-700 mb-1">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              placeholder="you@university.edu"
              className="w-full px-4 py-2.5 rounded-lg border border-gray-300 text-sm text-gray-900 outline-none focus:border-red-700 focus:ring-2 focus:ring-red-100 transition"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-gray-700 mb-1">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              placeholder="Enter your password"
              className="w-full px-4 py-2.5 rounded-lg border border-gray-300 text-sm text-gray-900 outline-none focus:border-red-700 focus:ring-2 focus:ring-red-100 transition"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 rounded-lg text-sm font-medium bg-red-900 text-white hover:bg-red-800 transition-all duration-200 disabled:opacity-50"
          >
            {isSubmitting ? "Logging in..." : "Login"}
          </button>
        </form>

        <p className="text-sm text-center mt-5 text-gray-600">
          No account?{" "}
          <Link
            to="/register"
            className="text-red-800 font-semibold hover:underline"
          >
            Register
          </Link>
        </p>
      </div>
    </div>
  )
}

export default LoginPage
