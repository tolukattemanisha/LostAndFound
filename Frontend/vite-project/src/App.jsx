import {BrowserRouter,Route,Routes} from 'react-router-dom'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import ItemDetailsPage from './pages/ItemDetailsPage'
import PostItemPage from './pages/PostItemPage'
import Navbar from './components/Navbar.jsx'
import RegisterPage from './pages/RegisterPage.jsx'
import MyPostsPage from "./pages/MyPostsPage"
import MatchesPage from "./pages/MatchesPage"
import VerifyPage from "./pages/VerifyPage"
import ProtectedRoute from './components/ProtectedRoute.jsx'

const App = () => {
    return (
        <BrowserRouter>
        <Navbar/>
        <div className="pt-20">
        <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/post" element={<ProtectedRoute><PostItemPage /></ProtectedRoute>} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/item/:id" element={<ItemDetailsPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/my-posts" element={<ProtectedRoute><MyPostsPage /></ProtectedRoute>} />
            <Route path="/matches" element={<ProtectedRoute><MatchesPage /></ProtectedRoute>} />
            <Route path="/verify/:matchId" element={<ProtectedRoute><VerifyPage /></ProtectedRoute>} />
        </Routes>
        </div>
        </BrowserRouter>
    )
}
export default App