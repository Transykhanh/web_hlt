import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Course from "./pages/Courses";
import CourseDetail from "./pages/CourseDetail";
import AdminCourses from "./pages/AdminCourses";
import Checkout from "./pages/Checkout";
import Learn from "./pages/Learn";

function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/courses" element={<Course />} />
                <Route path="/courses/:id" element={<CourseDetail />} />
                <Route path="/checkout/:id" element={<Checkout />} />
                <Route path="/learn/:courseId" element={<Learn />} />
                <Route path="/admin/courses" element={<AdminCourses />} />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
