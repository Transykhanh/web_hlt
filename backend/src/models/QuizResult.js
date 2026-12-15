const mongoose = require('mongoose');

const quizResultSchema = new mongoose.Schema({
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true, index: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  attempt: { type: Number, required: true },
  score: { type: Number, required: true, min: 0, max: 100 },
  passed: { type: Boolean, required: true },
  answers: [{
    questionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Question', required: true },
    selected: mongoose.Schema.Types.Mixed,
    isCorrect: { type: Boolean, required: true },
  }],
  submittedAt: { type: Date, default: Date.now },
}, { timestamps: true, collection: 'quiz_results' });

quizResultSchema.index({ quizId: 1, userId: 1, attempt: 1 }, { unique: true });

module.exports = mongoose.model('QuizResult', quizResultSchema);
