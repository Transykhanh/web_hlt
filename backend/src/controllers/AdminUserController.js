const crypto = require("crypto");
const mongoose = require("mongoose");
const User = require("../models/User");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const LessonProgress = require("../models/LessonProgress");
const Order = require("../models/Order");
const Review = require("../models/Review");
const InstructorProfile = require("../models/InstructorProfile");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const publicUser = (user) => {
  const value = typeof user.toObject === "function" ? user.toObject() : user;
  delete value.password;
  return value;
};

async function getUserStats(users) {
  const stats = Object.fromEntries(users.map((user) => [String(user._id), {
    enrolledCourses: 0, completedCourses: 0, completedLessons: 0, purchasedOrders: 0,
    teachingCourses: 0, totalStudents: 0, averageRating: 0,
  }]));
  if (!users.length) return stats;

  const students = users.filter((user) => user.role === "student");
  const instructors = users.filter((user) => user.isInstructor);
  const [enrollments, progress, orders, courseGroups] = await Promise.all([
    students.length ? Enrollment.aggregate([
      { $match: { userId: { $in: students.map((user) => user._id) }, status: { $ne: "cancelled" } } },
      { $group: { _id: "$userId", enrolledCourses: { $sum: 1 }, completedCourses: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } } } },
    ]) : [],
    students.length ? LessonProgress.aggregate([
      { $match: { userId: { $in: students.map((user) => user._id) }, completed: true } },
      { $group: { _id: "$userId", completedLessons: { $sum: 1 } } },
    ]) : [],
    students.length ? Order.aggregate([
      { $match: { userId: { $in: students.map((user) => user._id) }, status: "paid" } },
      { $group: { _id: "$userId", purchasedOrders: { $sum: 1 } } },
    ]) : [],
    instructors.length ? Course.aggregate([
      { $match: { instructorId: { $in: instructors.map((user) => user._id) }, isDeleted: { $ne: true } } },
      { $group: { _id: "$instructorId", teachingCourses: { $sum: 1 } } },
    ]) : [],
  ]);

  for (const row of enrollments) {
    stats[String(row._id)].enrolledCourses = row.enrolledCourses;
    stats[String(row._id)].completedCourses = row.completedCourses;
  }
  for (const row of progress) stats[String(row._id)].completedLessons = row.completedLessons;
  for (const row of orders) stats[String(row._id)].purchasedOrders = row.purchasedOrders;
  for (const row of courseGroups) stats[String(row._id)].teachingCourses = row.teachingCourses;

  if (instructors.length) {
    const instructorIds = instructors.map((user) => user._id);
    const [studentGroups, ratings] = await Promise.all([
      Enrollment.aggregate([
        { $match: { status: { $ne: "cancelled" } } },
        { $lookup: { from: "courses", localField: "courseId", foreignField: "_id", as: "course" } },
        { $unwind: "$course" },
        { $match: { "course.instructorId": { $in: instructorIds }, "course.isDeleted": { $ne: true } } },
        { $group: { _id: { instructorId: "$course.instructorId", userId: "$userId" } } },
        { $group: { _id: "$_id.instructorId", totalStudents: { $sum: 1 } } },
      ]),
      Review.aggregate([
        { $match: { status: "visible" } },
        { $lookup: { from: "courses", localField: "courseId", foreignField: "_id", as: "course" } },
        { $unwind: "$course" },
        { $match: { "course.instructorId": { $in: instructorIds }, "course.isDeleted": { $ne: true } } },
        { $group: { _id: "$course.instructorId", averageRating: { $avg: "$rating" } } },
      ]),
    ]);
    for (const row of studentGroups) stats[String(row._id)].totalStudents = row.totalStudents;
    for (const row of ratings) stats[String(row._id)].averageRating = Number(row.averageRating.toFixed(1));
  }
  return stats;
}

const findActiveUser = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  return User.findOne({ _id: id, isDeleted: { $ne: true } });
};

exports.listUsers = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 15));
    const filter = { isDeleted: { $ne: true } };
    const conditions = [];
    const keyword = typeof req.query.keyword === "string" ? req.query.keyword : req.query.search;
    if (typeof keyword === "string" && keyword.trim()) {
      const search = new RegExp(escapeRegex(keyword.trim()), "i");
      conditions.push({ $or: [{ fullName: search }, { email: search }] });
    }
    if (req.query.role) {
      if (!["admin", "instructor", "student"].includes(req.query.role)) return res.status(400).json({ message: "Vai trò không hợp lệ." });
      if (req.query.role === "instructor") conditions.push({ role: "student", isInstructor: true });
      else if (req.query.role === "student") conditions.push({ role: "student", $or: [{ isInstructor: false }, { isInstructor: { $exists: false } }] });
      else conditions.push({ role: "admin" });
    }
    if (req.query.isInstructor !== undefined && req.query.isInstructor !== "") {
      if (!["true", "false"].includes(req.query.isInstructor)) return res.status(400).json({ message: "Bộ lọc giảng viên không hợp lệ." });
      conditions.push(req.query.isInstructor === "true" ? { isInstructor: true } : { $or: [{ isInstructor: false }, { isInstructor: { $exists: false } }] });
    }
    if (req.query.status) {
      if (!["active", "locked"].includes(req.query.status)) return res.status(400).json({ message: "Trạng thái không hợp lệ." });
      filter.status = req.query.status;
    }
    if (conditions.length) filter.$and = conditions;

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    const stats = await getUserStats(users);
    res.json({ data: users.map((user) => ({ ...user, stats: stats[String(user._id)] })), pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) } });
  } catch (error) {
    res.status(500).json({ message: "Không thể tải danh sách tài khoản." });
  }
};

exports.getUser = async (req, res) => {
  try {
    const user = await findActiveUser(req.params.id);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });
    const stats = (await getUserStats([user]))[String(user._id)];
    const [orders, enrollments, reviews, courses] = await Promise.all([
      Order.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20).populate("courseId", "title").lean(),
      Enrollment.find({ userId: user._id }).sort({ enrolledAt: -1 }).limit(20).populate("courseId", "title").lean(),
      Review.find({ userId: user._id }).sort({ createdAt: -1 }).limit(20).populate("courseId", "title").lean(),
      user.isInstructor ? Course.find({ instructorId: user._id, isDeleted: { $ne: true } }).select("title status studentCount averageRating").sort({ createdAt: -1 }).limit(20).lean() : [],
    ]);
    res.json({ data: { ...publicUser(user), stats, activity: { orders, enrollments, reviews, courses } } });
  } catch (error) {
    res.status(500).json({ message: "Không thể tải thông tin tài khoản." });
  }
};

exports.createUser = async (req, res) => {
  try {
    const { fullName, email, password, role = "student", isInstructor = false, bio = "", avatar = "" } = req.body || {};
    if (typeof fullName !== "string" || !fullName.trim() || typeof email !== "string" || !email.trim() || typeof password !== "string" || password.length < 6) {
      return res.status(400).json({ message: "Vui lòng nhập họ tên, email và mật khẩu ít nhất 6 ký tự." });
    }
    if (!["admin", "student", "instructor"].includes(role)) return res.status(400).json({ message: "Loại tài khoản không hợp lệ." });
    const instructor = role === "instructor" || (role === "student" && isInstructor === true);
    const user = await User.create({ fullName: fullName.trim(), email: email.trim().toLowerCase(), password, avatar: typeof avatar === "string" ? avatar.trim() : "", role: role === "instructor" ? "student" : role, isInstructor: instructor });
    if (instructor) await InstructorProfile.create({ userId: user._id, bio: typeof bio === "string" ? bio.trim() : "" });
    res.status(201).json({ data: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Email này đã được sử dụng." });
    res.status(400).json({ message: error.message || "Không thể tạo tài khoản." });
  }
};

exports.updateUser = async (req, res) => {
  try {
    const user = await findActiveUser(req.params.id);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });
    const { fullName, email, avatar } = req.body || {};
    if (fullName !== undefined) {
      if (typeof fullName !== "string" || !fullName.trim()) return res.status(400).json({ message: "Họ tên không được để trống." });
      user.fullName = fullName.trim();
    }
    if (email !== undefined) {
      if (typeof email !== "string" || !email.trim()) return res.status(400).json({ message: "Email không hợp lệ." });
      user.email = email.trim().toLowerCase();
    }
    if (avatar !== undefined) {
      if (typeof avatar !== "string") return res.status(400).json({ message: "Avatar không hợp lệ." });
      user.avatar = avatar.trim();
    }
    await user.save();
    res.json({ data: publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Email này đã được sử dụng." });
    res.status(400).json({ message: error.message || "Không thể cập nhật tài khoản." });
  }
};

async function setUserStatus(req, res, status) {
  try {
    const user = await findActiveUser(req.params.id);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });
    if (String(user._id) === String(req.user._id) && status !== "active") return res.status(400).json({ message: "Bạn không thể tự khóa tài khoản của mình." });
    user.status = status;
    await user.save();
    res.json({ data: publicUser(user) });
  } catch (error) {
    res.status(500).json({ message: "Không thể cập nhật trạng thái tài khoản." });
  }
}
exports.lockUser = (req, res) => setUserStatus(req, res, "locked");
exports.unlockUser = (req, res) => setUserStatus(req, res, "active");

exports.grantInstructor = async (req, res) => {
  try {
    const user = await findActiveUser(req.params.id);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });
    if (user.role === "admin") return res.status(400).json({ message: "Tài khoản admin không cần cấp quyền giảng viên." });
    user.isInstructor = true;
    await user.save();
    await InstructorProfile.updateOne({ userId: user._id }, { $setOnInsert: { userId: user._id } }, { upsert: true, setDefaultsOnInsert: true });
    res.json({ data: publicUser(user) });
  } catch (error) {
    res.status(500).json({ message: "Không thể cấp quyền giảng viên." });
  }
};

exports.revokeInstructor = async (req, res) => {
  try {
    const user = await findActiveUser(req.params.id);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });
    user.isInstructor = false;
    await user.save();
    res.json({ data: publicUser(user), message: "Đã thu hồi quyền giảng viên. Khóa học và hồ sơ hiện có vẫn được giữ lại." });
  } catch (error) {
    res.status(500).json({ message: "Không thể thu hồi quyền giảng viên." });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const user = await findActiveUser(req.params.id);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });
    const temporaryPassword = crypto.randomBytes(9).toString("base64url");
    user.password = temporaryPassword;
    await user.save();
    res.json({ data: publicUser(user), temporaryPassword });
  } catch (error) {
    res.status(500).json({ message: "Không thể đặt lại mật khẩu." });
  }
};

exports.softDeleteUser = async (req, res) => {
  try {
    const user = await findActiveUser(req.params.id);
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });
    if (String(user._id) === String(req.user._id)) return res.status(400).json({ message: "Bạn không thể xóa tài khoản admin đang đăng nhập." });
    user.isDeleted = true;
    user.status = "locked";
    await user.save();
    res.json({ message: "Đã xóa mềm tài khoản; dữ liệu liên quan được giữ nguyên." });
  } catch (error) {
    res.status(500).json({ message: "Không thể xóa tài khoản." });
  }
};
