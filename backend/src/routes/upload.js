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
const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const ext = require('path').extname(file.originalname || '').toLowerCase();
    const allowed = new Set(['.pdf', '.ppt', '.pptx', '.doc', '.docx', '.xls', '.xlsx', '.zip', '.rar', '.7z', '.txt', '.md', '.js', '.html', '.css', '.json', '.sql']);
    if (!allowed.has(ext)) return callback(new Error('INVALID_DOCUMENT_TYPE'));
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

router.post("/avatar", authMiddleware, upload.single("image"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "Bạn chưa chọn ảnh đại diện." });

  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: "web_hlt/avatars", resource_type: "image" },
        (error, uploaded) => (error ? reject(error) : resolve(uploaded))
      );
      stream.end(req.file.buffer);
    });
    return res.json({ url: result.secure_url, publicId: result.public_id });
  } catch (error) {
    console.error("Cloudinary avatar upload failed:", error.message, error.http_code || error.name);
    return res.status(502).json({ message: "Không thể tải ảnh đại diện lên Cloudinary.", code: error.http_code || error.name });
  }
});

router.post('/lesson-material', authMiddleware, (req, res, next) => {
  if (req.user?.role === 'admin' || req.user?.isInstructor) return next();
  return res.status(403).json({ message: 'Chỉ giảng viên mới được tải tài liệu bài học lên.' });
}, documentUpload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Bạn chưa chọn tài liệu.' });
  try {
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'web_hlt/lesson-materials', resource_type: 'raw', use_filename: true, unique_filename: true },
        (error, uploaded) => (error ? reject(error) : resolve(uploaded)),
      );
      stream.end(req.file.buffer);
    });
    const filename = req.file.originalname.replace(/[\\/]/g, '_').replace(/[^\w.-]/g, '_');
    // Cloudinary appends a raw file's original extension to the downloaded filename.
    // Including the extension in fl_attachment is parsed as a format flag.
    const downloadName = filename.replace(/\.[^.]+$/, '') || 'tai-lieu';
    const downloadUrl = result.secure_url.replace('/raw/upload/', `/raw/upload/fl_attachment:${downloadName}/`);
    return res.json({ name: req.file.originalname, url: downloadUrl, downloadUrl, publicId: result.public_id, bytes: result.bytes });
  } catch (error) {
    console.error('Cloudinary document upload failed:', error.message, error.http_code || error.name);
    return res.status(502).json({ message: 'Không thể tải tài liệu lên Cloudinary.', code: error.http_code || error.name });
  }
});

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ message: "Ảnh tối đa 5 MB; tài liệu tối đa 25 MB." });
  }
  if (error.message === "INVALID_IMAGE_TYPE") {
    return res.status(400).json({ message: "Chỉ chấp nhận tệp ảnh" });
  }
  if (error.message === 'INVALID_DOCUMENT_TYPE') return res.status(400).json({ message: 'Định dạng tài liệu chưa được hỗ trợ.' });
  return next(error);
});

module.exports = router;
