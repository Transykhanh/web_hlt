const mongoose = require('mongoose');

const quizSchema = new mongoose.Schema({
  courseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
  chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter' },
  lessonId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lesson' },
  title: { type: String, required: true, trim: true },
  description: String,
  passScore: { type: Number, default: 60 },
  timeLimit: { type: Number },
  maxAttempts: { type: Number, default: 3 },
}, { timestamps: true });

quizSchema.index({ courseId: 1 });

module.exports = mongoose.model('Quiz', quizSchema);
