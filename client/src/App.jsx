// client/src/App.jsx
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import ProtectedRoute, { homeFor } from './routes/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import MyTickets from './pages/customer/MyTickets';
import NewTicket from './pages/customer/NewTicket';
import TicketDetail from './pages/customer/TicketDetail';
import StaffTickets from './pages/staff/StaffTickets';
import StaffTicketDetail from './pages/staff/StaffTicketDetail';
import Users from './pages/admin/Users';
import Analytics from './pages/admin/Analytics';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
        <Routes>
          <Route path="/" element={<RootRedirect />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Customer */}
          <Route
            path="/customer"
            element={
              <ProtectedRoute roles={['customer']}>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<MyTickets />} />
            <Route path="new" element={<NewTicket />} />
            <Route path="tickets/:id" element={<TicketDetail />} />
          </Route>

          {/* Agent */}
          <Route
            path="/agent"
            element={
              <ProtectedRoute roles={['agent']}>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<StaffTickets />} />
            <Route path="tickets/:id" element={<StaffTicketDetail />} />
          </Route>

          {/* Admin (analytics comes on Day 12) */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute roles={['admin']}>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<StaffTickets />} />
            <Route path="tickets/:id" element={<StaffTicketDetail />} />
            <Route path="users" element={<Users />} />
            <Route path="analytics" element={<Analytics />} />
          </Route>

          <Route path="*" element={<RootRedirect />} />
        </Routes>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}