const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  rating: { type: Number, required: true, min: 1, max: 5 },
  comment: String,
  status: { type: String, enum: ['visible', 'hidden'], default: 'visible' },
}, { timestamps: true });

reviewSchema.index({ courseId: 1, status: 1 });

module.exports = mongoose.model('Review', reviewSchema);
