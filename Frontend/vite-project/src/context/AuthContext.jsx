import { createContext, useContext, useState } from "react"
const AuthContext = createContext()

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem("token"))

  const rawUser = localStorage.getItem("user")

  const [user, setUser] = useState(
    rawUser && rawUser !== "undefined"
      ? JSON.parse(rawUser)
      : null
  )

  // LOGIN
  const login = (tokenData, userData) => {
    localStorage.setItem("token", tokenData)
    localStorage.setItem("user", JSON.stringify(userData))
    
    setToken(tokenData)
    setUser(userData)
  }

  // LOGOUT
  const logout = () => {
    localStorage.removeItem("token")
    localStorage.removeItem("user")

    setToken(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        login,
        logout,
        isAuthenticated: !!token
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// CUSTOM HOOK
export const useAuth = () => {
  return useContext(AuthContext)
}