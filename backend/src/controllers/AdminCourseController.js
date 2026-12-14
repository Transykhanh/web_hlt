const mongoose = require("mongoose");
const Course = require("../models/Course");
const Category = require("../models/Category");
const User = require("../models/User");
const { getProfilesByUserIds, attachProfileToCourse } = require("../services/instructorService");

const editableFields = [
  "title",
  "slug",
  "description",
  "thumbnail",
  "categoryId",
  "instructorId",
  "price",
  "level",
  "duration",
  "learningOutcomes",
  "requirements",
  "status",
];

const slugify = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "khoa-hoc";

const makeUniqueSlug = async (value, excludeId) => {
  const base = slugify(value);
  let slug = base;
  let suffix = 2;

  while (await Course.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) })) {
    slug = `${base}-${suffix++}`;
  }

  return slug;
};

const pickCourseFields = (body) => {
  const values = {};
  for (const field of editableFields) {
    if (Object.prototype.hasOwnProperty.call(body, field)) values[field] = body[field];
  }
  return values;
};

const validateCourse = async (values, { partial = false } = {}) => {
  if (!partial || Object.hasOwn(values, "title")) {
    if (typeof values.title !== "string" || !values.title.trim()) {
      return "Tên khóa học là bắt buộc";
    }
  }

  for (const field of ["slug", "description", "thumbnail", "duration"]) {
    if (Object.hasOwn(values, field) && values[field] !== null && typeof values[field] !== "string") {
      return `${field} phải là chuỗi`;
    }
  }
  if (Object.hasOwn(values, "price") && (values.price === "" || !Number.isFinite(Number(values.price)) || Number(values.price) < 0)) {
    return "Học phí phải là số không âm";
  }

  if (Object.hasOwn(values, "level") && !["beginner", "intermediate", "advanced"].includes(values.level)) {
    return "Trình độ không hợp lệ";
  }

  if (Object.hasOwn(values, "status") && !["draft", "pending", "published", "rejected"].includes(values.status)) {
    return "Trạng thái khóa học không hợp lệ";
  }

  if (Object.hasOwn(values, "categoryId")) {
    if (!mongoose.isValidObjectId(values.categoryId)) return "categoryId không hợp lệ";
    const category = await Category.findOne({ _id: values.categoryId, status: "active" }).select("_id");
    if (!category) return "Danh mục không tồn tại hoặc không hoạt động";
  } else if (!partial) {
    return "Danh mục là bắt buộc";
  }

  if (Object.hasOwn(values, "instructorId")) {
    if (!mongoose.isValidObjectId(values.instructorId)) return "instructorId không hợp lệ";
    const instructor = await User.findOne({
      _id: values.instructorId,
      isInstructor: true,
      status: "active",
    }).select("_id");
    if (!instructor) return "Giảng viên không tồn tại hoặc chưa được kích hoạt";
  } else if (!partial) {
    return "Giảng viên là bắt buộc";
  }

  for (const field of ["learningOutcomes", "requirements"]) {
    if (Object.hasOwn(values, field) && (!Array.isArray(values[field]) || values[field].some((item) => typeof item !== "string"))) {
      return `${field} phải là một danh sách chuỗi`;
    }
  }

  return null;
};

exports.getAdminCategories = async (req, res) => {
  try {
    const categories = await Category.find({ status: "active" }).select("name description").sort({ name: 1 });
    return res.json({ data: categories });
  } catch (error) {
    return handleError(res, error);
  }
};

exports.getAdminInstructors = async (req, res) => {
  try {
    const instructors = await User.find({ isInstructor: true, status: "active" })
      .select("fullName email avatar")
      .sort({ fullName: 1 })
      .lean();
    const profilesMap = await getProfilesByUserIds(instructors.map((instructor) => instructor._id));
    const data = instructors.map((instructor) => ({
      ...instructor,
      profile: profilesMap[instructor._id.toString()] || null,
    }));
    return res.json({ data });
  } catch (error) {
    return handleError(res, error);
  }
};

const handleError = (res, error) => {
  if (error.code === 11000) {
    return res.status(409).json({ message: "Slug khóa học đã tồn tại" });
  }
  if (error.name === "ValidationError" || error.name === "CastError") {
    return res.status(400).json({ message: error.message });
  }
  console.error(error);
  return res.status(500).json({ message: "Lỗi máy chủ" });
};

// GET /api/admin/courses?keyword=&status=&level=&includeDeleted=&page=&limit=
exports.getAdminCourses = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const filter = {};

    if (req.query.includeDeleted !== "true") filter.isDeleted = false;
    if (["draft", "pending", "published", "rejected"].includes(req.query.status)) filter.status = req.query.status;
    if (["beginner", "intermediate", "advanced"].includes(req.query.level)) filter.level = req.query.level;
    if (req.query.keyword?.trim()) {
      const safeKeyword = req.query.keyword.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.title = { $regex: safeKeyword, $options: "i" };
    }

    const [courses, total] = await Promise.all([
      Course.find(filter)
        .populate("categoryId", "name")
        .populate("instructorId", "fullName email avatar")
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Course.countDocuments(filter),
    ]);

    const profilesMap = await getProfilesByUserIds(courses.map((course) => course.instructorId?._id));
    return res.json({
      data: courses.map((course) => attachProfileToCourse(course, profilesMap)),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return handleError(res, error);
  }
};

// POST /api/admin/courses
exports.createCourse = async (req, res) => {
  try {
    const values = pickCourseFields(req.body || {});
    values.instructorId = values.instructorId || req.user._id;
    const validationError = await validateCourse(values);
    if (validationError) return res.status(400).json({ message: validationError });

    const slugSource = values.slug?.trim() || values.title;
    values.slug = await makeUniqueSlug(slugSource);
    if (Object.hasOwn(values, "price")) values.price = Number(values.price);

    const course = await Course.create(values);
    await course.populate("categoryId", "name");
    await course.populate("instructorId", "fullName email avatar");
    const profilesMap = await getProfilesByUserIds([course.instructorId?._id]);
    return res.status(201).json({ message: "Tạo khóa học thành công", data: attachProfileToCourse(course, profilesMap) });
  } catch (error) {
    return handleError(res, error);
  }
};

// PUT /api/admin/courses/:id
exports.updateCourse = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "ID khóa học không hợp lệ" });
    }

    const course = await Course.findOne({ _id: req.params.id, isDeleted: false });
    if (!course) return res.status(404).json({ message: "Không tìm thấy khóa học" });

    const values = pickCourseFields(req.body || {});
    if (Object.keys(values).length === 0) {
      return res.status(400).json({ message: "Không có thông tin hợp lệ để cập nhật" });
    }

    const validationError = await validateCourse(values, { partial: true });
    if (validationError) return res.status(400).json({ message: validationError });

    if (Object.hasOwn(values, "title") && !Object.hasOwn(values, "slug")) {
      values.slug = await makeUniqueSlug(values.title, course._id);
    } else if (Object.hasOwn(values, "slug")) {
      values.slug = await makeUniqueSlug(values.slug?.trim() || values.title || course.title, course._id);
    }
    if (Object.hasOwn(values, "price")) values.price = Number(values.price);

    Object.assign(course, values);
    await course.save();
    await course.populate("categoryId", "name");
    await course.populate("instructorId", "fullName email avatar");
    const profilesMap = await getProfilesByUserIds([course.instructorId?._id]);
    return res.json({ message: "Cập nhật khóa học thành công", data: attachProfileToCourse(course, profilesMap) });
  } catch (error) {
    return handleError(res, error);
  }
};

// PATCH /api/admin/courses/:id/status
exports.updateCourseStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "ID khóa học không hợp lệ" });
    }
    const { status } = req.body || {};
    if (!["draft", "published"].includes(status)) {
      return res.status(400).json({ message: "Trạng thái phải là draft hoặc published" });
    }

    const course = await Course.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: { status } },
      { new: true, runValidators: true }
    ).populate("categoryId", "name");

    if (!course) return res.status(404).json({ message: "Không tìm thấy khóa học" });
    await course.populate("instructorId", "fullName email avatar");
    const profilesMap = await getProfilesByUserIds([course.instructorId?._id]);
    return res.json({ message: "Cập nhật trạng thái thành công", data: attachProfileToCourse(course, profilesMap) });
  } catch (error) {
    return handleError(res, error);
  }
};

// DELETE /api/admin/courses/:id (soft delete)
exports.deleteCourse = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "ID khóa học không hợp lệ" });
    }

    const course = await Course.findOneAndUpdate(
      { _id: req.params.id, isDeleted: false },
      { $set: { isDeleted: true } },
      { new: true }
    );
    if (!course) return res.status(404).json({ message: "Không tìm thấy khóa học" });
    return res.json({ message: "Đã chuyển khóa học vào thùng rác", data: course });
  } catch (error) {
    return handleError(res, error);
  }
};
