const router = require("express").Router();
const authMiddleware = require("../middlewares/AuthMiddleware");
const adminMiddleware = require("../middlewares/AdminMiddleware");
const { listUsers, updateUser } = require("../controllers/AdminUserController");

router.use(authMiddleware, adminMiddleware);
router.get("/", listUsers);
router.patch("/:id", updateUser);

module.exports = router;
