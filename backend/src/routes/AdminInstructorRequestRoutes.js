const router = require("express").Router();
const authMiddleware = require("../middlewares/AuthMiddleware");
const adminMiddleware = require("../middlewares/AdminMiddleware");
const requests = require("../controllers/InstructorRequestController");

router.use(authMiddleware, adminMiddleware);
router.get("/", requests.listRequests);
router.post("/:id/approve", requests.approveRequest);
router.post("/:id/reject", requests.rejectRequest);

module.exports = router;
