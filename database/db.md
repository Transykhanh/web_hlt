# Database mẫu – Website học lập trình

## Instructor profiles

Courses now reference the teaching user through `instructorId`; public instructor details are stored separately in `instructor_profiles`. The seed data has six users, including an Admin who can also teach and a separate demo instructor. The demo password is `Password@123`.

For an existing database, rebuild and start the backend, then run the non-destructive migration:

```powershell
docker compose up --build -d backend frontend
docker compose exec backend npm run migrate:instructors
```

To add or refresh the demo instructor data without replacing other users or courses, run from the project root:

```powershell
docker compose cp database/users.json mongo:/tmp/users.json
docker compose exec mongo mongoimport --db learncode --collection users --file /tmp/users.json --jsonArray --mode=upsert --upsertFields=_id
docker compose cp database/instructor_profiles.json mongo:/tmp/instructor_profiles.json
docker compose exec mongo mongoimport --db learncode --collection instructor_profiles --file /tmp/instructor_profiles.json --jsonArray --mode=upsert --upsertFields=_id
docker compose cp database/courses.json mongo:/tmp/courses.json
docker compose exec mongo mongoimport --db learncode --collection courses --file /tmp/courses.json --jsonArray --mode=upsert --upsertFields=_id
```

The migration preserves existing course records and transfers `createdBy` to `instructorId`. Avoid `--drop` on a database containing data you need to keep.

Dữ liệu seed cho MongoDB, định dạng Extended JSON (`$oid`, `$date`) nên `mongoimport` giữ đúng kiểu ObjectId/Date.

| File | Collection | Số bản ghi |
|---|---|---|
| users.json | users | 7 (1 admin, 6 student – 1 bị khóa; admin và 2 student có isInstructor=true) |
| instructor_profiles.json | instructor_profiles | 3 |
| categories.json | categories | 5 |
| courses.json | courses | 6 (2 miễn phí, 3 trả phí, 1 draft) |
| chapters.json | chapters | 11 |
| lessons.json | lessons | 33 (isPreview = true ở bài đầu mỗi khóa) |
| orders.json | orders | 6 (paid / pending / expired / cancelled) |
| payments.json | payments | 4 (3 success, 1 failed) |
| enrollments.json | enrollments | 8 (có 1 cancelled) |
| quizzes.json / questions.json | quizzes / questions | 5 / 15 (single_choice, multiple, true_false) |
| quiz_results.json | quiz_results | 7 (có attempt, passed) |
| reviews.json | reviews | 7 |
| lesson_progress.json | lesson_progress | 22 |
| _indexes.json | (mô tả index cần tạo) | 17 |

Tài khoản demo (mật khẩu chung `Password@123`, đã hash bcrypt):
`admin@codelearn.vn` (admin kiêm giảng viên), `giang.nguyen@codelearn.vn` (student kiêm giảng viên), `khoa.tran@codelearn.vn` (student kiêm giảng viên), `an.nguyen@example.com`, `binh.tran@example.com`, `cuong.le@example.com` (student), `dung.pham@example.com` (student, locked).

Import: `MONGO_URI="mongodb://localhost:27017/learncode" ./import.sh`

Lưu ý: database mẫu chỉ chứa thanh toán Stripe. Đơn `pending` có `expiresAt` cố định nên sẽ hết hạn sau khi seed – tạo đơn mới để thử luồng Stripe.

Bản 1.1: thêm slug/isDeleted/studentCount (courses), attachments (lessons), passScore/timeLimit/maxAttempts (quizzes), type/points (questions), attempt/passed (quiz_results), failReason (payments), completedAt (enrollments), avatar/lastLoginAt (users), collection reviews và các index mới.
