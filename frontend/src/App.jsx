import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import StudentLayout from "./components/StudentLayout";
import AdminLayout from "./components/AdminLayout";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Course from "./pages/Courses";
import CourseDetail from "./pages/CourseDetail";
import AdminCourses from "./pages/AdminCourses";
import Checkout from "./pages/Checkout";
import Learn from "./pages/Learn";
import InstructorDashboard from "./pages/InstructorDashboard";
import InstructorProfile from "./pages/InstructorProfile";
import AdminPendingCourses from "./pages/AdminPendingCourses";
import AdminDashboard from "./pages/AdminDashboard";
import MyCourses from "./pages/MyCourses";
import MyOrders from "./pages/MyOrders";
import MyReviews from "./pages/MyReviews";
import Quiz from "./pages/Quiz";
import CheckoutSuccess from "./pages/CheckoutSuccess";
import Profile from "./pages/Profile";
import AdminUsers from "./pages/AdminUsers";
import ForgotPassword from "./pages/ForgotPassword";
import AdminInstructorRequests from "./pages/AdminInstructorRequests";

function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route element={<StudentLayout />}>
                    <Route path="/" element={<Home />} />
                    <Route path="/courses" element={<Course />} />
                    <Route path="/my-courses" element={<MyCourses />} />
                    <Route path="/my-orders" element={<MyOrders />} />
                    <Route path="/my-reviews" element={<MyReviews />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="/courses/:id" element={<CourseDetail />} />
                    <Route path="/checkout/:id" element={<Checkout />} />
                    <Route path="/checkout/success" element={<CheckoutSuccess />} />
                </Route>
                <Route path="/login" element={<Login />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/register" element={<Register />} />
                <Route path="/learn/:courseId" element={<Learn />} />
                <Route path="/learn/:courseId/lesson/:lessonId" element={<Learn />} />
                <Route path="/learn/:courseId/quiz/:quizId" element={<Quiz />} />
                <Route path="/admin" element={<AdminLayout />}>
                    <Route index element={<Navigate to="dashboard" replace />} />
                    <Route path="dashboard" element={<AdminDashboard />} />
                    <Route path="courses" element={<AdminCourses />} />
                    <Route path="courses/pending" element={<AdminPendingCourses />} />
                    <Route path="users" element={<AdminUsers />} />
                    <Route path="instructor-requests" element={<AdminInstructorRequests />} />
                </Route>
                <Route path="/instructor/dashboard" element={<InstructorDashboard />} />
                <Route path="/instructor/courses" element={<InstructorDashboard coursesOnly />} />
                <Route path="/instructor/profile" element={<InstructorProfile />} />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
