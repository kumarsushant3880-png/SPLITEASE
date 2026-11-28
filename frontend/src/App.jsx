import { Link, Navigate, Route, Routes } from 'react-router-dom';
import HomePage from './pages/HomePage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import GroupsPage from './pages/GroupsPage.jsx';
import GroupDetailPage from './pages/GroupDetailPage.jsx';
import BalancesPage from './pages/BalancesPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import AuthenticatedLayout from './layouts/AuthenticatedLayout.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';

function AuthenticatedAppRoutes() {
  const { user, status } = useAuth();
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={status === 'loading' ? <div className="auth-loading">Checking your session...</div> : user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/register" element={status === 'loading' ? <div className="auth-loading">Checking your session...</div> : user ? <Navigate to="/dashboard" replace /> : <RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AuthenticatedLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/groups" element={<GroupsPage />} />
          <Route path="/groups/:groupId" element={<GroupDetailPage />} />
          <Route path="/groups/:groupId/balances" element={<BalancesPage />} />
          <Route path="/groups/:groupId/settlements" element={<BalancesPage />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider><AuthenticatedAppRoutes /></AuthProvider>
  );
}
