import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Course from "./pages/Courses";
import AdminCourses from "./pages/AdminCourses";

function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/courses" element={<Course />} />
                <Route path="/admin/courses" element={<AdminCourses />} />
            </Routes>
        </BrowserRouter>
    );
}

export default App;
