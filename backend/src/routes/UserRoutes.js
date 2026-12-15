const router = require("express").Router();
const authMiddleware = require("../middlewares/AuthMiddleware");
const { getMe, updateMe } = require("../controllers/UserController");

router.get("/me", authMiddleware, getMe);
router.put("/me", authMiddleware, updateMe);

module.exports = router;
