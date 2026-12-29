import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import ProtectedRoute from "./components/ProtectedRoute";
import AuthCallback from "./pages/AuthCallback";
import BookingCancel from "./pages/BookingCancel";
import BookingSuccess from "./pages/BookingSuccess";
import CreatorDashboard from "./pages/CreatorDashboard";
import Dashboard from "./pages/Dashboard";
import Home from "./pages/Home";
import Login from "./pages/Login";
import NotFound from "./pages/NotFound";
import SessionDetail from "./pages/SessionDetail";
import SessionForm from "./pages/SessionForm";

export default function App() {
  return (
    <Routes>
      {/* OAuth callback renders outside the layout (no flash of nav) */}
      <Route path="/auth/callback" element={<AuthCallback />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="sessions/:id" element={<SessionDetail />} />
        <Route path="login" element={<Login />} />
        <Route path="dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="creator" element={<ProtectedRoute creatorOnly><CreatorDashboard /></ProtectedRoute>} />
        <Route path="creator/sessions/new" element={<ProtectedRoute creatorOnly><SessionForm /></ProtectedRoute>} />
        <Route path="creator/sessions/:id/edit" element={<ProtectedRoute creatorOnly><SessionForm /></ProtectedRoute>} />
        <Route path="booking/success" element={<ProtectedRoute><BookingSuccess /></ProtectedRoute>} />
        <Route path="booking/cancel" element={<ProtectedRoute><BookingCancel /></ProtectedRoute>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
