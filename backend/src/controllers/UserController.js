const User = require("../models/User");
const InstructorProfile = require("../models/InstructorProfile");

const profileResponse = async (user) => ({
  user: user.toObject(),
  instructorProfile: user.isInstructor
    ? await InstructorProfile.findOne({ userId: user._id }).lean()
    : null,
});

exports.getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });
    res.json(await profileResponse(user));
  } catch (error) {
    res.status(500).json({ message: "Không thể tải hồ sơ cá nhân." });
  }
};

exports.updateMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "Không tìm thấy tài khoản." });

    if (Object.prototype.hasOwnProperty.call(req.body, "fullName")) {
      if (typeof req.body.fullName !== "string" || !req.body.fullName.trim()) {
        return res.status(400).json({ message: "Họ tên không được để trống." });
      }
      user.fullName = req.body.fullName.trim();
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "avatar")) {
      if (typeof req.body.avatar !== "string") {
        return res.status(400).json({ message: "Ảnh đại diện không hợp lệ." });
      }
      user.avatar = req.body.avatar.trim();
    }
    const profileFields = {};
    if (user.isInstructor) {
      if (Object.prototype.hasOwnProperty.call(req.body, "bio")) {
        if (typeof req.body.bio !== "string") return res.status(400).json({ message: "Giới thiệu không hợp lệ." });
        profileFields.bio = req.body.bio.trim();
      }
      if (Object.prototype.hasOwnProperty.call(req.body, "experience")) {
        if (typeof req.body.experience !== "string") return res.status(400).json({ message: "Kinh nghiệm không hợp lệ." });
        profileFields.experience = req.body.experience.trim();
      }
      if (Object.prototype.hasOwnProperty.call(req.body, "expertise")) {
        if (!Array.isArray(req.body.expertise) || req.body.expertise.some((item) => typeof item !== "string")) {
          return res.status(400).json({ message: "Chuyên môn phải là danh sách chuỗi." });
        }
        profileFields.expertise = [...new Set(req.body.expertise.map((item) => item.trim()).filter(Boolean))];
      }
      if (Object.prototype.hasOwnProperty.call(req.body, "socialLinks")) {
        const links = req.body.socialLinks;
        if (!links || typeof links !== "object" || Array.isArray(links)) {
          return res.status(400).json({ message: "Liên kết mạng xã hội không hợp lệ." });
        }
        for (const key of ["website", "linkedin", "github"]) {
          if (Object.prototype.hasOwnProperty.call(links, key)) {
            if (typeof links[key] !== "string") return res.status(400).json({ message: "Liên kết phải là chuỗi." });
            profileFields[`socialLinks.${key}`] = links[key].trim();
          }
        }
      }
    }

    await user.save();
    if (user.isInstructor && Object.keys(profileFields).length) {
      await InstructorProfile.findOneAndUpdate(
        { userId: user._id },
        { $set: profileFields, $setOnInsert: { userId: user._id } },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
      );
    }

    res.json(await profileResponse(user));
  } catch (error) {
    res.status(500).json({ message: "Không thể cập nhật hồ sơ cá nhân." });
  }
};
