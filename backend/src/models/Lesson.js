const mongoose = require('mongoose');

const lessonSchema = new mongoose.Schema({
  courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', required: true, index: true },
  title: { type: String, required: true, trim: true },
  content: String,
  videoUrl: String,
  codeExample: String,
  duration: { type: Number, default: 0, min: 0 },
  attachments: [{
    name: String,
    url: String,
  }],
  isPreview: { type: Boolean, default: false },
  isNew: { type: Boolean, default: false },
  isNewlyAdded: { type: Boolean, default: false },
  isHidden: { type: Boolean, default: false },
  addedAt: { type: Date, default: Date.now },
  order: { type: Number, default: 0 },
  approvalStatus: { type: String, enum: ['approved', 'pending', 'rejected'], default: 'approved', index: true },
  approvalNote: { type: String, default: '' },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  reviewedAt: { type: Date, default: null },
  pendingDeletion: { type: Boolean, default: false },
}, { timestamps: true });

lessonSchema.index({ courseId: 1, chapterId: 1, order: 1 });

module.exports = mongoose.model('Lesson', lessonSchema);
