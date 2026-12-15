require('dotenv').config();
const mongoose = require('mongoose');
const Course = require('../models/Course');

async function migrate() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not configured.');
  await mongoose.connect(process.env.MONGO_URI);
  const defaults = { approvalStatus: 'approved', approvalNote: '', reviewedBy: null, reviewedAt: null };
  const [chapterDefaults, lessonDefaults] = await Promise.all([
    mongoose.connection.collection('chapters').updateMany({ approvalStatus: { $exists: false } }, { $set: defaults }),
    mongoose.connection.collection('lessons').updateMany({ approvalStatus: { $exists: false } }, { $set: defaults }),
  ]);
  const pendingLessons = await mongoose.connection.collection('lessons').updateMany(
    { isNewlyAdded: true, approvalStatus: 'approved', courseId: { $in: await Course.distinct('_id', { status: 'published', isDeleted: false }) } },
    { $set: { approvalStatus: 'pending' } },
  );
  const publishedCourses = await Course.find({ status: 'published', isDeleted: false, reviewedAt: { $ne: null } }).select('_id reviewedAt').lean();
  let pendingChapterCount = 0;
  for (const course of publishedCourses) {
    const result = await mongoose.connection.collection('chapters').updateMany(
      { courseId: course._id, createdAt: { $gt: course.reviewedAt }, approvalStatus: 'approved' },
      { $set: { approvalStatus: 'pending' } },
    );
    pendingChapterCount += result.modifiedCount;
  }
  const coursesWithPendingChanges = await Promise.all((await Course.find({ status: 'published', isDeleted: false }).select('_id').lean()).map(async ({ _id }) => {
    const [chapters, lessons] = await Promise.all([
      mongoose.connection.collection('chapters').countDocuments({ courseId: _id, approvalStatus: 'pending' }),
      mongoose.connection.collection('lessons').countDocuments({ courseId: _id, approvalStatus: 'pending' }),
    ]);
    await Course.updateOne({ _id }, { $set: { hasPendingChanges: chapters + lessons > 0 } });
    return chapters + lessons > 0 ? 1 : 0;
  }));
  console.log(JSON.stringify({
    chaptersDefaulted: chapterDefaults.modifiedCount,
    lessonsDefaulted: lessonDefaults.modifiedCount,
    existingNewLessonsQueued: pendingLessons.modifiedCount,
    existingNewChaptersQueued: pendingChapterCount,
    coursesWithPendingChanges: coursesWithPendingChanges.reduce((sum, count) => sum + count, 0),
  }));
}

migrate()
  .catch((error) => { console.error('Approval status migration failed:', error.message); process.exitCode = 1; })
  .finally(async () => { if (mongoose.connection.readyState) await mongoose.disconnect(); });
