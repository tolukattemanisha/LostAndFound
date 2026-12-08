import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { useAuth } from "../context/AuthContext"
import { API_BASE_URL, parseJsonSafe } from "../config/api"


const LoginPage = () => {
  const navigate = useNavigate()
  const {login} = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")

  const handleLogin = async (e) => {
    e.preventDefault()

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
      setError("Something went wrong")
    }
  }

 return (
  <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center px-4">

    <div className="bg-white w-full max-w-sm p-8 rounded-2xl 
    shadow-[0_20px_60px_rgba(0,0,0,0.08)] border border-gray-100">

      <h2 className="text-xl font-semibold text-center text-gray-900 mb-6">
        Login
      </h2>

      {error && (
        <p className="text-red-700 text-sm mb-4 text-center">
          {error}
        </p>
      )}

      <form onSubmit={handleLogin} className="space-y-4">

        <input
          type="email"
          placeholder="Email"
          className="w-full px-4 py-2.5 rounded-lg border border-gray-200 
          text-sm outline-none 
          focus:border-red-600 focus:ring-2 focus:ring-red-100 
          transition"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Password"
          className="w-full px-4 py-2.5 rounded-lg border border-gray-200 
          text-sm outline-none 
          focus:border-red-600 focus:ring-2 focus:ring-red-100 
          transition"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <button
          type="submit"
          className="w-full py-2.5 rounded-lg text-sm font-medium 
          bg-red-900 text-white 
          hover:bg-red-900 
          transition-all duration-200"
        >
          Login
        </button>
      </form>

      <p className="text-sm text-center mt-5 text-gray-400">
        No account?{" "}
        <span
          onClick={() => navigate("/register")}
          className="text-red-800 cursor-pointer hover:underline"
        >
          Register
        </span>
      </p>

    </div>
  </div>
)
}

export default LoginPage