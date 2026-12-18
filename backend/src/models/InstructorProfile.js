const mongoose = require("mongoose");

const instructorProfileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true,
  },
  bio: { type: String, default: "" },
  experience: { type: String, default: "" },
  expertise: { type: [String], default: [] },
  socialLinks: {
    website: { type: String, default: "" },
    linkedin: { type: String, default: "" },
    github: { type: String, default: "" },
  },
  totalStudents: { type: Number, default: 0, min: 0 },
  totalCourses: { type: Number, default: 0, min: 0 },
  averageRating: { type: Number, default: 0, min: 0, max: 5 },
}, { timestamps: true, collection: "instructor_profiles" });

module.exports = mongoose.model("InstructorProfile", instructorProfileSchema);
