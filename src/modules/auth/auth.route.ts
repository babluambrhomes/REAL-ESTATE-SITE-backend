import { Router } from "express";
import {
  register,
  login,
  publicOtpVerify,
  privateOtpVerify,
  addContact,
  updatePassword,
  refreshToken,
  getWorkspaces,
  logout,
  forgotPasswordRequest,
  resetPassword,
} from "./auth.controller";
import {
  protect,
  validate,
  authRateLimit,
  registerRateLimit,
  refreshRateLimit,
  passwordResetRateLimit,
  otpRateLimit,
} from "../../middlewares";
import {
  registerSchema,
  loginSchema,
  verifyOtpSchema,
  confirmOtpSchema,
  refreshTokenSchema,
  forgotPasswordRequestSchema,
  resetPasswordSchema,
  addContactSchema,
  updatePasswordSchema,
} from "./auth.validation";

const router = Router();

router.post("/register", registerRateLimit, validate(registerSchema), register);
router.post("/login", validate(loginSchema), login);
// router.post("/login", authRateLimit, validate(loginSchema), login);
router.post("/public-otp-verify", otpRateLimit, validate(verifyOtpSchema), publicOtpVerify);
// router.post("/public-otp-verify", otpRateLimit, validate(verifyOtpSchema), publicOtpVerify);
// router.post("/private-otp-verify", protect, otpRateLimit, validate(confirmOtpSchema), privateOtpVerify);
router.post("/private-otp-verify", protect, validate(confirmOtpSchema), privateOtpVerify);
router.post("/refresh", refreshRateLimit, validate(refreshTokenSchema), refreshToken);
router.get("/workspaces", protect, getWorkspaces);
router.post("/forgot-password", otpRateLimit, validate(forgotPasswordRequestSchema), forgotPasswordRequest);
router.post("/reset-password", passwordResetRateLimit, validate(resetPasswordSchema), resetPassword);
router.patch("/me/contact", protect, validate(addContactSchema), addContact);
router.patch("/me/password", protect, validate(updatePasswordSchema), updatePassword);
router.post("/logout", protect, logout);

export default router;
