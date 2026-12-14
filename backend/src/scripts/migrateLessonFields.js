const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const mongoose = require('mongoose');

async function migrate() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is missing from backend/.env');
  await mongoose.connect(process.env.MONGO_URI);
  const lessons = mongoose.connection.collection('lessons');
  const durationResult = await lessons.updateMany({ duration: { $exists: false } }, { $set: { duration: 0 } });
  const isNewResult = await lessons.updateMany(
    { isNew: { $exists: false } },
    [{ $set: { isNew: { $ifNull: ['$isNewlyAdded', false] } } }],
  );
  console.log(`Updated ${durationResult.modifiedCount} lesson duration fields and ${isNewResult.modifiedCount} isNew fields.`);
}

migrate().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
});
