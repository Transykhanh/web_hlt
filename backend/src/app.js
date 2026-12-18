
const express = require('express');
const cors = require('cors');

const app = express();

const HomeRoutes = require('./routes/HomeRoutes');
const AuthRoutes = require('./routes/AuthRoutes');
const CourseRouters = require('./routes/CourseRouters');
const UploadRoutes = require('./routes/upload');
const EnrollmentRoutes = require('./routes/enrollment');
const OrderRoutes = require('./routes/order');
const StripeWebhookRoutes = require('./routes/stripeWebhook');
const UserRoutes = require('./routes/UserRoutes');
const AdminUserRoutes = require('./routes/AdminUserRoutes');
const passwordResetRoutes = require('./routes/passwordReset');
const reviewRoutes = require('./routes/ReviewRoutes');
const InstructorRequestRoutes = require('./routes/InstructorRequestRoutes');
const AdminInstructorRequestRoutes = require('./routes/AdminInstructorRequestRoutes');

// Middleware
app.use(cors());
app.use('/api/webhooks', StripeWebhookRoutes);
app.use(express.json());
app.use('/api', HomeRoutes);
app.use('/api', CourseRouters);
app.use('/api/users', UserRoutes);
app.use('/api/admin/users', AdminUserRoutes);
app.use('/api/instructor-requests', InstructorRequestRoutes);
app.use('/api/admin/instructor-requests', AdminInstructorRequestRoutes);
app.use('/api/upload', UploadRoutes);
app.use("/auth", AuthRoutes);
app.use('/api/enrollments', EnrollmentRoutes);
app.use('/api/orders', OrderRoutes);
app.use('/api/password-reset', passwordResetRoutes);
app.use('/api/reviews', reviewRoutes);

// API kiểm tra
app.get('/', (req, res) => {
    res.json({
        message: 'Website Hoc Lap Trinh API is running!'
    });
});

module.exports = app;
