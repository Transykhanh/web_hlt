require("dotenv").config();

const mongoose = require("mongoose");
const User = require("../models/User");
const Course = require("../models/Course");
const InstructorProfile = require("../models/InstructorProfile");

async function migrateInstructorProfiles() {
  await mongoose.connect(process.env.MONGO_URI);

  const courses = Course.collection;
  const copiedOwners = await courses.updateMany(
    { instructorId: { $exists: false }, createdBy: { $exists: true } },
    [{ $set: { instructorId: "$createdBy" } }, { $unset: "createdBy" }]
  );
  await courses.updateMany({ createdBy: { $exists: true } }, { $unset: { createdBy: "" } });

  await User.updateMany({ role: "admin" }, { $set: { isInstructor: true } });
  await User.updateMany(
    { role: "instructor" },
    { $set: { role: "student", isInstructor: true } }
  );

  const instructorIds = await courses.distinct("instructorId", { instructorId: { $exists: true } });
  await User.updateMany({ _id: { $in: instructorIds } }, { $set: { isInstructor: true } });
  const profiledUserIds = await InstructorProfile.distinct("userId");
  await User.updateMany({ _id: { $in: profiledUserIds } }, { $set: { isInstructor: true } });

  const instructors = await User.find({ isInstructor: true }).select("_id").lean();
  if (instructors.length) {
    await InstructorProfile.bulkWrite(instructors.map(({ _id }) => ({
      updateOne: {
        filter: { userId: _id },
        update: { $setOnInsert: { _id, userId: _id } },
        upsert: true,
      },
    })));
  }

  await Promise.all([Course.createIndexes(), InstructorProfile.createIndexes()]);
  const unassignedCourses = await courses.countDocuments({ instructorId: { $exists: false } });
  console.log(JSON.stringify({
    coursesMigrated: copiedOwners.modifiedCount,
    instructorsWithProfiles: instructors.length,
    unassignedCourses,
  }));
}

migrateInstructorProfiles()
  .catch((error) => {
    console.error("Instructor migration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
