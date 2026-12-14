const express = require("express");
const multer = require("multer");
const cloudinary = require("../config/cloudinary");
const authMiddleware = require("../middlewares/AuthMiddleware");

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    if (!file.mimetype.startsWith("image/")) {
      return callback(new Error("INVALID_IMAGE_TYPE"));
    }
    callback(null, true);
  },
});

router.post("/course-thumbnail", authMiddleware, (req, res, next) => {
  if (req.user?.role === "admin" || req.user?.isInstructor) return next();
  return res.status(403).json({ message: "Chỉ giảng viên hoặc admin mới được tải ảnh khóa học lên." });
}, upload.single("image"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "Chưa chọn ảnh" });

  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: "web_hlt/courses", resource_type: "image" },
        (error, uploaded) => (error ? reject(error) : resolve(uploaded))
      );
      stream.end(req.file.buffer);
    });

    return res.json({ url: result.secure_url, publicId: result.public_id });
  } catch (error) {
    console.error("Cloudinary upload failed:", error.message, error.http_code || error.name);
    return res.status(502).json({
      message: "Cloudinary từ chối upload ảnh",
      details: error.message,
      code: error.http_code || error.name,
    });
  }
});

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ message: "Ảnh không được vượt quá 5 MB" });
  }
  if (error.message === "INVALID_IMAGE_TYPE") {
    return res.status(400).json({ message: "Chỉ chấp nhận tệp ảnh" });
  }
  return next(error);
});

module.exports = router;
