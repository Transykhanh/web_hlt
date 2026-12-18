const router = require("express").Router();
const authMiddleware = require("../middlewares/AuthMiddleware");
const requests = require("../controllers/InstructorRequestController");

router.use(authMiddleware);
router.post("/", requests.createRequest);
router.get("/me", requests.getMyRequest);
router.delete("/me", requests.cancelMyRequest);

module.exports = router;
