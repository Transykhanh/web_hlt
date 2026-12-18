const mongoose = require("mongoose");

const instructorRequestSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  bio: { type: String, required: true, trim: true },
  expertise: { type: [String], default: [] },
  experience: { type: String, default: "", trim: true },
  socialLinks: {
    website: { type: String, default: "" },
    linkedin: { type: String, default: "" },
    github: { type: String, default: "" },
  },
  status: { type: String, enum: ["pending", "approved", "rejected", "cancelled"], default: "pending", index: true },
  reviewNote: { type: String, default: "" },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true, collection: "instructor_requests" });

instructorRequestSchema.index({ userId:  1 }, { unique: true, partialFilterExpression: { status: "pending" } });

module.exports = mongoose.model("InstructorRequest", instructorRequestSchema);
