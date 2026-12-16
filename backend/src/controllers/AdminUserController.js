const mongoose = require("mongoose");
const User = require("../models/User");
const InstructorProfile = require("../models/InstructorProfile");

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

exports.listUsers = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = {};
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const search = new RegExp(escapeRegex(req.query.search.trim()), "i");
      filter.$or = [{ fullName: search }, { email: search }];
    }
    if (req.query.role) {
      if (!["student", "admin"].includes(req.query.role)) return res.status(400).json({ message: "Vai trò không hợp lệ." });
      filter.role = req.query.role;
    }
    if (req.query.isInstructor !== undefined && req.query.isInstructor !== "") {
      if (!["true", "false"].includes(req.query.isInstructor)) return res.status(400).json({ message: "Bộ lọc giảng viên không hợp lệ." });
      filter.isInstructor = req.query.isInstructor === "true";
    }
    if (req.query.status) {
      if (!["active", "inactive", "banned", "locked"].includes(req.query.status)) return res.status(400).json({ message: "Trạng thái không hợp lệ." });
      filter.status = req.query.status;
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    res.json({ data: users, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (error) {
    res.status(500).json({ message: "Không thể tải danh sách tài khoản." });
  }
};

exports.updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: "ID tài khoản không hợp lệ." });
    const target = await User.findById(id);
    if (!target) return res.status(404).json({ message: "Không tìm thấy tài khoản." });

    const body = req.body || {};
    if (Object.prototype.hasOwnProperty.call(body, "fullName")) {
      if (typeof body.fullName !== "string" || !body.fullName.trim()) return res.status(400).json({ message: "Họ tên không được để trống." });
      target.fullName = body.fullName.trim();
    }
    if (Object.prototype.hasOwnProperty.call(body, "role")) {
      if (!["student", "admin"].includes(body.role)) return res.status(400).json({ message: "Vai trò không hợp lệ." });
      if (String(target._id) === String(req.user.id) && body.role === "student") return res.status(400).json({ message: "Bạn không thể tự hạ quyền quản trị của mình." });
      target.role = body.role;
    }
    if (Object.prototype.hasOwnProperty.call(body, "isInstructor")) {
      if (typeof body.isInstructor !== "boolean") return res.status(400).json({ message: "isInstructor phải là true hoặc false." });
      target.isInstructor = body.isInstructor;
    }
    if (Object.prototype.hasOwnProperty.call(body, "status")) {
      if (!["active", "locked", "banned"].includes(body.status)) return res.status(400).json({ message: "Trạng thái không hợp lệ." });
      if (String(target._id) === String(req.user.id) && body.status !== "active") return res.status(400).json({ message: "Bạn không thể tự khóa hoặc vô hiệu hóa tài khoản của mình." });
      target.status = body.status;
    }

    await target.save();
    if (target.isInstructor) {
      await InstructorProfile.updateOne(
        { userId: target._id },
        { $setOnInsert: { userId: target._id } },
        { upsert: true, setDefaultsOnInsert: true }
      );
    }
    res.json({ data: target.toObject() });
  } catch (error) {
    res.status(500).json({ message: "Không thể cập nhật tài khoản." });
  }
};
