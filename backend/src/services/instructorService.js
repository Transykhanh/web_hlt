const InstructorProfile = require("../models/InstructorProfile");

async function getProfilesByUserIds(userIds) {
  const ids = [...new Set((userIds || []).filter(Boolean).map((id) => id.toString()))];
  if (!ids.length) return {};

  const profiles = await InstructorProfile.find({ userId: { $in: ids } }).lean();
  return Object.fromEntries(profiles.map((profile) => [profile.userId.toString(), profile]));
}

function attachProfileToCourse(course, profilesMap) {
  if (!course) return course;
  const result = typeof course.toObject === "function" ? course.toObject() : { ...course };
  const instructorUser = result.instructorId;
  if (!instructorUser || typeof instructorUser !== "object" || !instructorUser._id) {
    return { ...result, instructor: null };
  }

  const profile = profilesMap[instructorUser._id.toString()] || null;
  return {
    ...result,
    instructor: {
      _id: instructorUser._id,
      fullName: instructorUser.fullName,
      email: instructorUser.email,
      avatar: instructorUser.avatar || profile?.avatar || "",
      bio: profile?.bio || "",
      expertise: profile?.expertise || [],
      socialLinks: profile?.socialLinks || {},
      totalStudents: profile?.totalStudents || 0,
      totalCourses: profile?.totalCourses || 0,
      averageRating: profile?.averageRating || 0,
    },
  };
}

module.exports = { getProfilesByUserIds, attachProfileToCourse };
