require('dotenv').config();

const mongoose = require('mongoose');
const Course = require('../models/Course');
const Lesson = require('../models/Lesson');

async function migrateCourseReviewFields() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not configured.');
  await mongoose.connect(process.env.MONGO_URI);

  const lessons = await Lesson.collection.updateMany({}, [{
    $set: {
      isNewlyAdded: { $ifNull: ['$isNewlyAdded', { $ifNull: ['$isNew', false] }] },
      isHidden: { $ifNull: ['$isHidden', false] },
      addedAt: { $ifNull: ['$addedAt', { $ifNull: ['$createdAt', new Date()] }] },
    },
  }, { $unset: 'isNew' }]);

  const courses = await Course.collection.updateMany({}, [{
    $set: {
      hasPendingChanges: { $ifNull: ['$hasPendingChanges', false] },
      reviewNote: { $ifNull: ['$reviewNote', ''] },
      reviewedBy: { $ifNull: ['$reviewedBy', null] },
      reviewedAt: { $ifNull: ['$reviewedAt', null] },
      submittedAt: { $ifNull: ['$submittedAt', null] },
    },
  }]);

  const changedCourseIds = await Lesson.distinct('courseId', { isNewlyAdded: true, isHidden: false });
  if (changedCourseIds.length) {
    await Course.collection.updateMany(
      { _id: { $in: changedCourseIds }, status: 'published' },
      { $set: { hasPendingChanges: true } }
    );
  }

  console.log(JSON.stringify({
    lessonsMatched: lessons.matchedCount,
    lessonsModified: lessons.modifiedCount,
    coursesMatched: courses.matchedCount,
    coursesModified: courses.modifiedCount,
    coursesWithPendingLessonChanges: changedCourseIds.length,
  }));
}

migrateCourseReviewFields()
  .catch((error) => {
    console.error('Course review field migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
