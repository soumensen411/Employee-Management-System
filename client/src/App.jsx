import { Toaster } from "react-hot-toast"
import { Navigate, Route, Routes } from "react-router-dom"
import LoginLanding from "./pages/LoginLanding"
import Layout from "./pages/Layout"
import Dashboard from "./pages/Dashboard"
import Employess from "./pages/Employees"
import Attendance from "./pages/Attendance"
import Leave from "./pages/Leave"
import Payslips from "./pages/Payslips"
import Settings from "./pages/Settings"
import PrintPayslips from "./pages/PrintPayslips"
import LoginForm from "./components/LoginForm"
import { useAuth } from "./context/AuthContext"

const RoleRoute = ({ allowedRoles, children }) => {
  const { user } = useAuth();
  if (!user || !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
};

const App = () => {
  return (
    <>
      <Toaster />
      <Routes>
        <Route path="/login" element={<LoginLanding />} />

        <Route path="/login/admin" element={<LoginForm role ="admin"title ="Admin Portal" subtitle = "Sign in to manage the organization"/>} />

        <Route path="/login/employee" element={<LoginForm role ="employee" title ="Employee Portal" subtitle ="Sign in to access your account" />} />

        <Route element={<Layout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/employees" element={<RoleRoute allowedRoles={["ADMIN"]}><Employess /></RoleRoute>} />
          <Route path="/attendance" element={<RoleRoute allowedRoles={["EMPLOYEE"]}><Attendance /></RoleRoute>} />
          <Route path="/leave" element={<Leave />} />
          <Route path="/payslips" element={<Payslips />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="/print/payslips/:id" element={<PrintPayslips />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  )

}
export default App