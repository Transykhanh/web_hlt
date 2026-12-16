const router = require("express").Router();
const authMiddleware = require("../middlewares/AuthMiddleware");
const adminMiddleware = require("../middlewares/AdminMiddleware");
const users = require("../controllers/AdminUserController");

router.use(authMiddleware, adminMiddleware);
router.get("/", users.listUsers);
router.post("/", users.createUser);
router.get("/:id", users.getUser);
router.put("/:id", users.updateUser);
router.post("/:id/lock", users.lockUser);
router.post("/:id/unlock", users.unlockUser);
router.post("/:id/grant-instructor", users.grantInstructor);
router.post("/:id/revoke-instructor", users.revokeInstructor);
router.post("/:id/reset-password", users.resetPassword);
router.delete("/:id", users.softDeleteUser);

module.exports = router;
