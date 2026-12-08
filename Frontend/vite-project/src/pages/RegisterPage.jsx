import { useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { API_BASE_URL, parseJsonSafe } from "../config/api"

const RegisterPage = () => {
  const navigate = useNavigate()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const handleRegister = async (e) => {
    e.preventDefault()
    setError("")
    setSuccess("")

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError("Name is required")
      return
    }

    try {
      const res = await fetch(`${API_BASE_URL}/users/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: trimmedName,
          email: email.trim().toLowerCase(),
          password
        })
      })
      const data = await parseJsonSafe(res)

      if (!res.ok) {
        setError(data.message || "Registration failed")
        return
      }

      setSuccess("Account created successfully. Redirecting to login...")
      setName("")
      setEmail("")
      setPassword("")
      navigate("/login")

    } catch (err) {
      console.error(err)
      setError("Something went wrong")
    }
  }

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#f5f5f5] flex items-center justify-center px-4 py-12">
      <div className="bg-white p-10 rounded-2xl shadow-md border border-gray-200 w-full max-w-md">
        <h1 className="text-xl font-semibold text-center text-gray-900 mb-6">
          Create Account
        </h1>

        {error && (
          <p role="alert" aria-live="assertive" className="text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm mb-4 text-center">
            {error}
          </p>
        )}

        {success && (
          <p role="status" aria-live="polite" className="text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-sm mb-4 text-center">
            {success}
          </p>
        )}

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label htmlFor="register-name" className="block text-xs font-semibold text-gray-700 mb-1">
              Name
            </label>
            <input
              id="register-name"
              type="text"
              placeholder="Your full name"
              className="w-full border border-gray-300 p-3 rounded-lg text-sm text-gray-900 outline-none focus:border-red-700"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="register-email" className="block text-xs font-semibold text-gray-700 mb-1">
              Email
            </label>
            <input
              id="register-email"
              type="email"
              placeholder="you@university.edu"
              className="w-full border border-gray-300 p-3 rounded-lg text-sm text-gray-900 outline-none focus:border-red-700"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <label htmlFor="register-password" className="block text-xs font-semibold text-gray-700 mb-1">
              Password (minimum 6 characters)
            </label>
            <input
              id="register-password"
              type="password"
              placeholder="At least 6 characters"
              className="w-full border border-gray-300 p-3 rounded-lg text-sm text-gray-900 outline-none focus:border-red-700"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            className="w-full bg-[#7a1010] hover:bg-[#6a0e0e] text-white py-3 rounded-lg text-sm font-medium mt-1"
          >
            Register
          </button>
        </form>

        <p className="text-center text-sm text-gray-600 mt-4">
          Already have an account?{" "}
          <Link
            to="/login"
            className="text-[#7a1010] font-semibold hover:underline"
          >
            Login
          </Link>
        </p>
      </div>
    </div>
  )
}

export default RegisterPage
