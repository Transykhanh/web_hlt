const crypto = require('crypto');
const User = require('../models/User');
const PasswordResetOtp = require('../models/PasswordResetOtp');
const { sendPasswordResetOtp } = require('../services/mailService');

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const OTP_RESEND_AFTER_SECONDS = Math.ceil(OTP_COOLDOWN_MS / 1000);
const OTP_MAX_ATTEMPTS = 5;
const GENERIC_SENT_MESSAGE = 'Nếu email tồn tại, mã OTP đã được gửi. Nếu bạn vừa yêu cầu mã, hãy kiểm tra hộp thư trước khi yêu cầu lại.';
const normalizeEmail = (email) => typeof email === 'string' ? email.trim().toLowerCase() : '';
const hashOtp = (otp) => crypto.createHash('sha256').update(otp).digest();

exports.requestOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    if (!email) return res.status(400).json({ message: 'Vui lòng nhập email hợp lệ.' });

    const user = await User.findOne({ email, isDeleted: { $ne: true } });
    if (!user) return res.json({ message: GENERIC_SENT_MESSAGE, resendAfterSeconds: OTP_RESEND_AFTER_SECONDS });

    const now = new Date();
    const recentOtp = await PasswordResetOtp.findOne({
      userId: user._id,
      used: false,
      expiresAt: { $gt: now },
      createdAt: { $gt: new Date(now.getTime() - OTP_COOLDOWN_MS) },
    });
    if (recentOtp) return res.json({ message: GENERIC_SENT_MESSAGE, resendAfterSeconds: OTP_RESEND_AFTER_SECONDS });

    await PasswordResetOtp.deleteMany({ userId: user._id, used: false });
    user.resetToken = null;
    user.resetTokenExpires = null;
    await user.save();

    const otp = crypto.randomInt(100000, 1000000).toString();
    const record = await PasswordResetOtp.create({
      userId: user._id,
      otpHash: hashOtp(otp).toString('hex'),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
    });

    try {
      await sendPasswordResetOtp(user.email, otp);
    } catch (error) {
      await PasswordResetOtp.deleteOne({ _id: record._id });
      throw error;
    }

    return res.json({ message: GENERIC_SENT_MESSAGE, resendAfterSeconds: OTP_RESEND_AFTER_SECONDS });
  } catch (error) {
    console.error('[Forgot Password] OTP email delivery failed:', error.message);
    return res.status(503).json({ message: 'Không thể gửi email lúc này. Vui lòng thử lại sau.' });
  }
};

exports.verifyOtp = async (req, res) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: 'Vui lòng nhập email và mã OTP gồm 6 chữ số.' });
    }

    const user = await User.findOne({ email, isDeleted: { $ne: true } });
    if (!user) return res.status(400).json({ message: 'Mã OTP không hợp lệ hoặc đã hết hạn.' });

    const record = await PasswordResetOtp.findOne({
      userId: user._id,
      used: false,
      expiresAt: { $gt: new Date() },
    }).select('+otpHash').sort({ createdAt: -1 });
    if (!record || record.attempts >= OTP_MAX_ATTEMPTS) {
      if (record && !record.used) {
        record.used = true;
        await record.save();
      }
      return res.status(400).json({ message: 'Mã OTP không hợp lệ hoặc đã hết hạn.' });
    }

    if (typeof record.otpHash !== 'string' || !/^[a-f\d]{64}$/i.test(record.otpHash)) {
      record.used = true;
      await record.save();
      return res.status(400).json({ message: 'Mã OTP không hợp lệ hoặc đã hết hạn. Hãy yêu cầu mã mới.' });
    }
    const submittedHash = hashOtp(otp);
    const storedHash = Buffer.from(record.otpHash, 'hex');
    const matches = storedHash.length === submittedHash.length && crypto.timingSafeEqual(storedHash, submittedHash);
    if (!matches) {
      record.attempts += 1;
      if (record.attempts >= OTP_MAX_ATTEMPTS) record.used = true;
      await record.save();
      return res.status(400).json({ message: record.used ? 'Đã nhập sai quá số lần cho phép. Hãy yêu cầu mã OTP mới.' : 'Mã OTP không đúng.' });
    }

    record.used = true;
    await record.save();

    const resetToken = crypto.randomBytes(32).toString('hex');
    user.resetToken = resetToken;
    user.resetTokenExpires = new Date(Date.now() + 5 * 60 * 1000);
    await user.save();

    return res.json({ message: 'Xác nhận OTP thành công.', resetToken });
  } catch (error) {
    console.error('[Verify OTP] Failed:', error.message);
    return res.status(500).json({ message: 'Không thể xác nhận OTP.' });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const resetToken = typeof req.body?.resetToken === 'string' ? req.body.resetToken : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!resetToken || !newPassword) return res.status(400).json({ message: 'Thiếu thông tin đặt lại mật khẩu.' });
    if (newPassword.length < 6) return res.status(400).json({ message: 'Mật khẩu phải có ít nhất 6 ký tự.' });

    const user = await User.findOne({ resetToken, resetTokenExpires: { $gt: new Date() }, isDeleted: { $ne: true } });
    if (!user) return res.status(400).json({ message: 'Phiên đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' });

    // User's pre-save hook hashes the plaintext password once.
    user.password = newPassword;
    user.resetToken = null;
    user.resetTokenExpires = null;
    await user.save();

    return res.json({ message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.' });
  } catch (error) {
    console.error('[Reset Password] Failed:', error.message);
    return res.status(500).json({ message: 'Không thể đặt lại mật khẩu.' });
  }
};
