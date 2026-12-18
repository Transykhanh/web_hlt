const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  slug: { type: String, unique: true },
  description: String,
  thumbnail: { type: String, default: '' },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  price: { type: Number, default: 0, min: 0 },
  level: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'beginner' },
  status: { type: String, enum: ['draft', 'pending', 'published', 'rejected'], default: 'draft' },
  reviewNote: { type: String, default: '' },
  reviewHistory: [{
    action: { type: String, enum: ['approved', 'rejected', 'returned'], required: true },
    note: { type: String, default: '' },
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: Date.now },
  }],
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  submittedAt: { type: Date, default: null },
  submittedFromStatus: { type: String, enum: ['draft', 'rejected'], default: null },
  hasPendingChanges: { type: Boolean, default: false },
  pendingCourseChanges: { type: mongoose.Schema.Types.Mixed, default: null },
  withdrawalRequestedAt: { type: Date, default: null },
  withdrawalRequestNote: { type: String, default: '' },
  instructorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  duration: String,
  learningOutcomes: [String],
  requirements: [String],
  isDeleted: { type: Boolean, default: false },
  studentCount: { type: Number, default: 0 },
}, { timestamps: true });

courseSchema.index({ title: 'text', description: 'text' });

module.exports = mongoose.model('Course', courseSchema);
