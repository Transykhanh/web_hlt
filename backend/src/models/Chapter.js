const mongoose = require('mongoose');

const chapterSchema = new mongoose.Schema({
  courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  title: { type: String, required: true, trim: true },
  description: String,
  order: { type: Number, default: 0 },
  approvalStatus: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'approved', index: true },
  approvalNote: { type: String, default: '' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  pendingDeletion: { type: Boolean, default: false },
}, { timestamps: true });

chapterSchema.index({ courseId: 1, order: 1 });

module.exports = mongoose.model('Chapter', chapterSchema);
