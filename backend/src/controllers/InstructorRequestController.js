const mongoose = require("mongoose");
const InstructorRequest = require("../models/InstructorRequest");
const InstructorProfile = require("../models/InstructorProfile");

const cleanLinks = (links = {}) => Object.fromEntries(["website", "linkedin", "github"].map((key) => [key, typeof links[key] === "string" ? links[key].trim() : ""]));

exports.createRequest = async (req, res) => {
  try {
    if (req.user.isInstructor) return res.status(409).json({ message: "Tài khoản của bạn đã là giảng viên." });
    const pending = await InstructorRequest.findOne({ userId: req.user._id, status: "pending" });
    if (pending) return res.status(409).json({ message: "Bạn đã có yêu cầu đang chờ duyệt.", data: pending });
    const { bio, expertise, experience, socialLinks } = req.body || {};
    if (typeof bio !== "string" || !bio.trim()) return res.status(400).json({ message: "Vui lòng nhập phần giới thiệu." });
    if (experience !== undefined && typeof experience !== "string") return res.status(400).json({ message: "Kinh nghiệm không hợp lệ." });
    if (expertise !== undefined && (!Array.isArray(expertise) || expertise.some((item) => typeof item !== "string"))) return res.status(400).json({ message: "Chuyên môn phải là danh sách chuỗi." });
    const links = socialLinks || {};
    if (!links || typeof links !== "object" || Array.isArray(links) || ["website", "linkedin", "github"].some((key) => links[key] !== undefined && typeof links[key] !== "string")) return res.status(400).json({ message: "Liên kết mạng xã hội không hợp lệ." });
    const request = await InstructorRequest.create({ userId: req.user._id, bio: bio.trim(), expertise: [...new Set((expertise || []).map((item) => item.trim()).filter(Boolean))], experience: (experience || "").trim(), socialLinks: cleanLinks(links), status: "pending" });
    return res.status(201).json({ data: request });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "Bạn đã có yêu cầu đang chờ duyệt." });
    return res.status(500).json({ message: "Không thể gửi yêu cầu giảng viên." });
  }
};

exports.getMyRequest = async (req, res) => {
  try { return res.json({ data: await InstructorRequest.findOne({ userId: req.user._id }).sort({ createdAt: -1 }).lean() }); }
  catch { return res.status(500).json({ message: "Không thể tải yêu cầu giảng viên." }); }
};

exports.cancelMyRequest = async (req, res) => {
  try {
    const request = await InstructorRequest.findOneAndUpdate({ userId: req.user._id, status: "pending" }, { $set: { status: "cancelled" } }, { new: true });
    if (!request) return res.status(404).json({ message: "Không tìm thấy yêu cầu đang chờ duyệt." });
    return res.json({ data: request });
  } catch { return res.status(500).json({ message: "Không thể hủy yêu cầu." }); }
};

exports.listRequests = async (req, res) => {
  try {
    const status = req.query.status || "pending";
    if (!["pending", "approved", "rejected", "cancelled", "all"].includes(status)) return res.status(400).json({ message: "Trạng thái yêu cầu không hợp lệ." });
    const filter = status === "all" ? {} : { status };
    const data = await InstructorRequest.find(filter).populate("userId", "fullName email avatar createdAt").sort({ createdAt: -1 }).lean();
    return res.json({ data });
  } catch { return res.status(500).json({ message: "Không thể tải danh sách yêu cầu." }); }
};

async function findPending(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) { res.status(400).json({ message: "ID yêu cầu không hợp lệ." }); return null; }
  const request = await InstructorRequest.findOne({ _id: req.params.id, status: "pending" });
  if (!request) res.status(404).json({ message: "Yêu cầu không tồn tại hoặc đã được xử lý." });
  return request;
}

exports.approveRequest = async (req, res) => {
  let request;
  try {
    const pending = await findPending(req, res);
    if (!pending) return;
    request = await InstructorRequest.findOneAndUpdate({ _id: pending._id, status: "pending" }, { $set: { status: "approved", reviewNote: typeof req.body?.reviewNote === "string" ? req.body.reviewNote.trim() : "", reviewedBy: req.user._id, reviewedAt: new Date() } }, { new: true });
    if (!request) return res.status(409).json({ message: "Yêu cầu vừa được admin khác xử lý." });
    await InstructorProfile.updateOne({ userId: request.userId }, { $setOnInsert: { userId: request.userId, bio: request.bio, experience: request.experience, expertise: request.expertise, socialLinks: request.socialLinks, totalCourses: 0, totalStudents: 0, averageRating: 0 } }, { upsert: true, setDefaultsOnInsert: true });
    const User = require("../models/User");
    await User.updateOne({ _id: request.userId }, { $set: { isInstructor: true } });
    return res.json({ data: request });
  } catch (error) {
    if (request) await InstructorRequest.updateOne({ _id: request._id, status: "approved" }, { $set: { status: "pending", reviewedBy: null, reviewedAt: null, reviewNote: "" } });
    return res.status(500).json({ message: "Không thể duyệt yêu cầu." });
  }
};

exports.rejectRequest = async (req, res) => {
  try {
    const reviewNote = req.body?.reviewNote;
    if (typeof reviewNote !== "string" || !reviewNote.trim()) return res.status(400).json({ message: "Vui lòng nhập lý do từ chối." });
    const request = await findPending(req, res);
    if (!request) return;
    request.status = "rejected"; request.reviewNote = reviewNote.trim(); request.reviewedBy = req.user._id; request.reviewedAt = new Date();
    await request.save();
    return res.json({ data: request });
  } catch { return res.status(500).json({ message: "Không thể từ chối yêu cầu." }); }
};
