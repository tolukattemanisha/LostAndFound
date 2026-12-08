import express from "express";
import { createUser, loginUser } from "../controllers/userController.js";
import { loginSchema, registerSchema, validateBody } from "../validation/schemas.js";

const router = express.Router();

router.post("/register", validateBody(registerSchema), createUser);
router.post("/login", validateBody(loginSchema), loginUser);

export default router;
