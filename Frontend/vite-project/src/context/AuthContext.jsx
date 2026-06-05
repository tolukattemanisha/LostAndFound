import { createContext, useContext, useState } from "react"
const AuthContext = createContext()

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(localStorage.getItem("token"))

  const rawUser = localStorage.getItem("loggedInUser")

  const [userCurrentData, setUserCurrentData] = useState(
    rawUser && rawUser !== "undefined"
      ? JSON.parse(rawUser)
      : null
  )

  // LOGIN
  const login = (tokenData, currentUser) => {
    localStorage.setItem("token", tokenData)
    localStorage.setItem("loggedInUser", JSON.stringify(currentUser))
    
    setToken(tokenData)
    setUserCurrentData(currentUser)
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