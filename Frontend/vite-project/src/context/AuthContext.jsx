import { createContext, useContext, useState } from "react"

const AuthContext = createContext()

const isTokenValid = (token) => {
  if (!token || token === "undefined" || token === "null") return false
  try {
    const payload = JSON.parse(atob(token.split(".")[1]))
    if (payload.exp && payload.exp * 1000 <= Date.now()) {
      return false
    }
    return true
  } catch {
    return false
  }
}

const readStoredUser = () => {
  const rawUser = localStorage.getItem("loggedInUser")
  if (!rawUser || rawUser === "undefined" || rawUser === "null") return null
  try {
    return JSON.parse(rawUser)
  } catch {
    localStorage.removeItem("loggedInUser")
    return null
  }
}

const readStoredToken = () => {
  const storedToken = localStorage.getItem("token")
  if (!isTokenValid(storedToken)) {
    localStorage.removeItem("token")
    localStorage.removeItem("loggedInUser")
    return null
  }
  return storedToken
}

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(readStoredToken)
  const [userCurrentData, setUserCurrentData] = useState(() => (
    readStoredToken() ? readStoredUser() : null
  ))

  // LOGIN
  const login = (tokenData, currentUser) => {
    if (!isTokenValid(tokenData)) return
    localStorage.setItem("token", tokenData)
    localStorage.setItem("loggedInUser", JSON.stringify(currentUser ?? null))

    setToken(tokenData)
    setUserCurrentData(currentUser ?? null)
  }

  // LOGOUT
  const logout = () => {
    localStorage.removeItem("token")
    localStorage.removeItem("loggedInUser")

    setToken(null)
    setUserCurrentData(null)
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        userCurrentData,
        login,
        logout,
        isAuthenticated: isTokenValid(token)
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