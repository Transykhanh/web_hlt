const jwt = require('jsonwebtoken');
const User = require('../models/User');

module.exports = async (req, res, next) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return next();

  try {
    const decoded = jwt.verify(header.slice(7), process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);
    if (user && !user.isDeleted && user.status === 'active') req.user = user;
  } catch {
    // Course details are public; an absent, invalid, or expired token stays anonymous.
  }

  return next();
};
