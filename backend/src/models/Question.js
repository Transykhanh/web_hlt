const mongoose = require('mongoose');

const questionSchema = new mongoose.Schema({
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true, index: true },
  type: { type: String, enum: ['single_choice', 'multiple', 'true_false'], default: 'single_choice' },
  content: { type: String, required: true, trim: true },
  options: [{ key: { type: String, required: true }, text: { type: String, required: true } }],
  correctAnswer: { type: mongoose.Schema.Types.Mixed, required: true },
  points: { type: Number, default: 1, min: 0 },
  explanation: { type: String, default: '' },
  order: { type: Number, default: 0 },
}, { timestamps: true, collection: 'questions' });

questionSchema.index({ quizId: 1, order: 1 });

module.exports = mongoose.model('Question', questionSchema);
