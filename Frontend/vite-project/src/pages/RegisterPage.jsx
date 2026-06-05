import { useState } from "react"
import { useNavigate } from "react-router-dom"

const RegisterPage = () => {
  const navigate = useNavigate()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")

  const handleRegister = async (e) => {
    e.preventDefault()                                    

    try {
      const res = await fetch("http://localhost:3000/users/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name,
          email: email.trim().toLowerCase(),
          password
        })
      })
      console.log(res)
      const data = await res.json()
      console.log("Register response:", data)
      
      if (!res.ok) {
        setError(data.message)
        return
      }
      
      //  IMPORTANT FIX
      // localStorage.setItem("loggedInUser", JSON.stringify(data.createdUser))

      alert("Account created successfully")

      setName("")
      setEmail("")
      setPassword("")
      setError("")
      navigate("/login")
      window.location.reload() // force navbar update

    } catch (err) {
      console.error(err)
      setError("Something went wrong")
    }
  }

return (
    <div className="min-h-screen bg-[#f5f5f5] flex items-center justify-center">
      <div className="bg-white p-10 rounded-2xl shadow-md w-full max-w-md">

        <h2 className="text-xl font-semibold text-center text-gray-900 mb-6">
          Create Account
        </h2>

        {error && (
          <p className="text-red-600 text-sm mb-4 text-center">{error}</p>
        )}

        <form onSubmit={handleRegister} className="space-y-3">
          <input
            type="text"
            placeholder="Name"
            className="w-full border border-gray-200 p-3 rounded-lg text-sm outline-none focus:border-gray-400"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            type="email"
            placeholder="Email"
            className="w-full border border-gray-200 p-3 rounded-lg text-sm outline-none focus:border-gray-400"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="Password"
            className="w-full border border-gray-200 p-3 rounded-lg text-sm outline-none focus:border-gray-400"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <button
            type="submit"
            className="w-full bg-[#7a1010] hover:bg-[#6a0e0e] text-white py-3 rounded-lg text-sm font-medium mt-1"
          >
            Register
          </button>
        </form>

        <p className="text-center text-sm text-gray-400 mt-4">
          Already have an account?{" "}
          <span
            onClick={() => navigate("/login")}
            className="text-[#7a1010] cursor-pointer"
          >
            Login
          </span>
        </p>
      </div>
    </div>
  )
}

export default RegisterPage