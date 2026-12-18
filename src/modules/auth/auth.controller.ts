import { Response } from "express";
import { ApiResponse, asyncHandler } from "../../utils";
import { AuthRequest } from "../../types";
import {
  RegisterInput,
  LoginInput,
  RefreshTokenInput,
  VerifyOtpInput,
  ConfirmOtpInput,
  ForgotPasswordRequestInput,
  ResetPasswordInput,
  AddContactInput,
  UpdatePasswordInput,
} from "./auth.validation";
import * as authService from "./auth.service";
import { getAccessCookieOptions, getRefreshCookieOptions } from "../../helpers";

const setAuthCookies = (res: Response, accessToken: string, refreshToken: string) => {
  res.cookie("accessToken", accessToken, getAccessCookieOptions());
  res.cookie("refreshToken", refreshToken, getRefreshCookieOptions());
};

const register = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userAgent = req.headers["user-agent"];
  const ipAddress = req.ip;
  const result = await authService.register(req.body as RegisterInput, userAgent, ipAddress) as any;

  if (!result.accessToken) {
    res.status(200).json(new ApiResponse(200, result, "OTP sent successfully"));
    return;
  }

  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(201).json(new ApiResponse(201, result, "Registered successfully"));
});

const login = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userAgent = req.headers["user-agent"];
  const ipAddress = req.ip;
  const result = await authService.login(req.body as LoginInput, userAgent, ipAddress) as any;

  if (!result.accessToken) {
    res.status(200).json(new ApiResponse(200, result, "OTP sent successfully"));
    return;
  }

  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(200).json(new ApiResponse(200, result, "Logged in successfully"));
});

const publicOtpVerify = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await authService.publicOtpVerify(req.body as VerifyOtpInput);
  res.status(200).json(new ApiResponse(200, null, result.message));
});

const privateOtpVerify = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userAgent = req.headers["user-agent"];
  const ipAddress = req.ip;
  const result = await authService.privateOtpVerify(
    req.user!.id,
    req.body as ConfirmOtpInput,
    userAgent,
    ipAddress
  ) as any;

  setAuthCookies(res, result.accessToken, result.refreshToken);
  res.status(200).json(new ApiResponse(200, result, "Verified successfully"));
});

const refreshToken = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { refreshToken: token } = req.body as RefreshTokenInput;

  const result = await authService.refreshAccessToken(token);

  res.cookie("accessToken", result.accessToken, getAccessCookieOptions());
  res.cookie("refreshToken", result.refreshToken, getRefreshCookieOptions());

  res.status(200).json(
    new ApiResponse(200, result, "Token refreshed successfully")
  );
});

const getWorkspaces = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await authService.getWorkspaceSummary(req.user!.id);

  res.status(200).json(new ApiResponse(200, result, "Workspaces fetched"));
});

const logout = asyncHandler(async (req: AuthRequest, res: Response) => {
  const refreshToken = req.cookies?.refreshToken;
  await authService.logout(refreshToken);

  res.clearCookie("accessToken");
  res.clearCookie("refreshToken", { path: "/api/v1/auth" });

  res.status(200).json(new ApiResponse(200, null, "Logged out successfully"));
});

const forgotPasswordRequest = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await authService.forgotPasswordRequest(req.body as ForgotPasswordRequestInput);
  res.status(200).json(new ApiResponse(200, null, result.message));
});

const resetPassword = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await authService.resetPassword(req.body as ResetPasswordInput);
  res.status(200).json(new ApiResponse(200, null, result.message));
});

const addContact = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await authService.addContact(req.user!.id, req.body as AddContactInput);
  res.status(200).json(new ApiResponse(200, null, result.message));
});

const updatePassword = asyncHandler(async (req: AuthRequest, res: Response) => {
  const result = await authService.updatePassword(req.user!.id, req.body as UpdatePasswordInput);
  res.status(200).json(new ApiResponse(200, null, result.message));
});

export {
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
};
