module.exports = (req, res, next) => {
  if (!req.user?.isInstructor) return res.status(403).json({ message: 'Chỉ giảng viên mới được truy cập.' });
  next();
};
