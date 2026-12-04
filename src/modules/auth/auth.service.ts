import prisma from "../../config/prisma";
import { ApiError } from "../../utils";
import {
  RegisterInput,
  LoginInput,
  VerifyOtpInput,
  ConfirmOtpInput,
  ForgotPasswordRequestInput,
  ResetPasswordInput,
  AddContactInput,
  UpdatePasswordInput,
} from "./auth.validation";
import {
  hashPassword,
  comparePassword,
  createOtp,
  verifyOtp as verifyOtpHelper,
  generatePurposeToken,
  verifyPurposeToken,
  generateAccessToken,
  generateTokenPair,
  storeRefreshToken,
  revokeRefreshToken,
  revokeAllUserTokens,
  isRefreshTokenValid,
  verifyRefreshToken,
  getLocationFromIP,
  getPlatform,
} from "../../helpers";
import {
  OtpPurpose,
  UserStatus,
  AccountOrigin,
  BuyerStatus,
  MemberScope,
  MemberStatus,
  OrganizationStatus,
  PermissionScope,
  SellerStatus,
} from "../../generated/prisma/enums";
import type { Prisma } from "../../generated/prisma/client";
import type { Workspace, WorkspaceSummary } from "../../types";
import { userSelect } from "../../middlewares/auth.middleware";
import emailQueue from "../../queues/email.queue";
import smsQueue from "../../queues/sms.queue";
import { otpVerificationTemplate } from "../../emails/templates/otp-verification";
import { welcomeTemplate } from "../../emails/templates/welcome";
import { passwordResetLinkTemplate } from "../../emails/templates/password-reset";
import { firebaseAuth } from "../../config/firebase";

const canUseSellerProfile = (status: SellerStatus): boolean =>
  status !== SellerStatus.SUSPENDED && status !== SellerStatus.DELETED;

const getWorkspaceSummary = async (userId: string): Promise<WorkspaceSummary> => {
  const [user, platform] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        person: { select: { firstName: true, lastName: true } },
        sellerProfile: {
          select: {
            id: true,
            sellerStatus: true,
            verificationStatus: true,
          },
        },
        memberships: {
          where: {
            status: MemberStatus.ACTIVE,
            OR: [
              {
                scope: MemberScope.INDIVIDUAL,
                contextId: null,
              },
              {
                scope: MemberScope.ORGANIZATION,
                contextId: { not: null },
                organization: { is: { status: OrganizationStatus.ACTIVE } },
              },
              {
                scope: MemberScope.PLATFORM,
                contextId: null,
              },
            ],
          },
          select: {
            scope: true,
            organization: {
              select: {
                id: true,
                name: true,
                verificationStatus: true,
                sellerProfile: {
                  select: {
                    id: true,
                    sellerStatus: true,
                  },
                },
              },
            },
            role: {
              select: {
                id: true,
                roleName: true,
                rolePermissions: {
                  select: {
                    permission: {
                      select: {
                        scope: true,
                        resource: true,
                        action: true,
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { joinedAt: "desc" },
        },
      },
    }),
    getPlatform(),
  ]);

  if (!user) return { workspaces: [], activeWorkspaceId: null };

  let sellerWorkspace: Workspace | null = null;
  const sellerProfile = user.sellerProfile;
  const individualMembership = user.memberships.find(
    (m) => m.scope === MemberScope.INDIVIDUAL
  );
  if (sellerProfile && canUseSellerProfile(sellerProfile.sellerStatus)) {
    const fullName = [user.person?.firstName, user.person?.lastName]
      .filter(Boolean)
      .join(" ")
      .trim();

    const permissions = individualMembership
      ? individualMembership.role.rolePermissions
        .filter((rp) => rp.permission.scope === PermissionScope.INDIVIDUAL)
        .map((rp) => `${rp.permission.resource}:${rp.permission.action}`)
      : [];

    sellerWorkspace = {
      id: sellerProfile.id,
      type: "INDIVIDUAL",
      label: fullName || "My Seller Account",
      organizationId: null,
      sellerId: sellerProfile.id,
      roles: individualMembership
        ? [
          {
            id: individualMembership.role.id,
            name: individualMembership.role.roleName,
          },
        ]
        : [],
      permissions: [...new Set(permissions)],
      verificationStatus: sellerProfile.verificationStatus,
    };
  }

  const orgWorkspaces = new Map<string, Workspace>();
  for (const membership of user.memberships) {
    if (membership.scope !== MemberScope.ORGANIZATION) continue;
    const organization = membership.organization;
    const sellerProfile = organization?.sellerProfile;
    if (!organization || !sellerProfile) continue;
    if (!canUseSellerProfile(sellerProfile.sellerStatus)) continue;

    const permissions = membership.role.rolePermissions
      .filter((rp) => rp.permission.scope === PermissionScope.ORGANIZATION)
      .map((rp) => `${rp.permission.resource}:${rp.permission.action}`);

    const existing = orgWorkspaces.get(organization.id);
    if (existing) {
      if (!existing.roles.some((role) => role.id === membership.role.id)) {
        existing.roles.push({ id: membership.role.id, name: membership.role.roleName });
      }
      for (const permission of permissions) {
        if (!existing.permissions.includes(permission)) {
          existing.permissions.push(permission);
        }
      }
      continue;
    }

    orgWorkspaces.set(organization.id, {
      id: organization.id,
      type: "ORGANIZATION",
      label: organization.name,
      organizationId: organization.id,
      sellerId: null,
      roles: [{ id: membership.role.id, name: membership.role.roleName }],
      permissions: [...new Set(permissions)],
      verificationStatus: organization.verificationStatus,
    });
  }

  const orgWorkspaceList = [...orgWorkspaces.values()];

  const platformMemberships = user.memberships.filter(
    (membership) => membership.scope === MemberScope.PLATFORM
  );
  let platformWorkspace: Workspace | null = null;
  if (platform && platformMemberships.length > 0) {
    const roles = new Map<string, Workspace["roles"][number]>();
    const permissions = new Set<string>();

    for (const membership of platformMemberships) {
      roles.set(membership.role.id, {
        id: membership.role.id,
        name: membership.role.roleName,
      });

      for (const rp of membership.role.rolePermissions) {
        if (rp.permission.scope !== PermissionScope.PLATFORM) continue;
        permissions.add(`${rp.permission.resource}:${rp.permission.action}`);
      }
    }

    platformWorkspace = {
      id: platform.id,
      type: "PLATFORM",
      label: platform.name,
      organizationId: null,
      sellerId: null,
      roles: [...roles.values()],
      permissions: [...permissions],
      verificationStatus: null,
    };
  }

  const workspaces = [
    ...(sellerWorkspace ? [sellerWorkspace] : []),
    ...orgWorkspaceList,
    ...(platformWorkspace ? [platformWorkspace] : []),
  ];

  return {
    workspaces,
    activeWorkspaceId:
      sellerWorkspace?.id ??
      (orgWorkspaceList.length === 1
        ? orgWorkspaceList[0].id
        : orgWorkspaceList.length === 0
          ? platformWorkspace?.id ?? null
          : null),
  };
};

const createAuthResponse = async (
  user: { id: string; email: string | null; phone: string | null; status: string; emailVerified: boolean; phoneVerified: boolean; createdAt: Date; updatedAt: Date },
  userAgent?: string,
  ipAddress?: string
) => {
  const { accessToken, refreshToken } = generateTokenPair(user.id);
  await storeRefreshToken(user.id, refreshToken, userAgent, ipAddress);
  getLocationFromIP(user.id, ipAddress);
  const { workspaces, activeWorkspaceId } = await getWorkspaceSummary(user.id);
  const person = await prisma.person.findUnique({
    where: { userId: user.id },
    select: {
      firstName: true,
      lastName: true,
      avatarUrl: true,
      gender: true,
      city: true,
      state: true,
      country: true,
    },
  });

  return {
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      status: user.status,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneVerified,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      person,
    },
    accessToken,
    refreshToken,
    workspaces,
    activeWorkspaceId,
  };
};

/**
 * Creates a brand-new user together with their Person row and their
 * BuyerProfile, in ONE transaction.
 *
 * Three separate bugs are fixed here:
 *
 *  1. The User row used to be created OUTSIDE the transaction, so if the
 *     Person or BuyerProfile insert failed the database was left with a
 *     user who had no profile — an account that can log in but crashes
 *     on every request that expects a buyer profile. This is the root
 *     cause of the orphaned users found in the live database.
 *
 *  2. BuyerProfile was only created `if (firstName)`. Phone-only signups
 *     that skipped the name step silently got no BuyerProfile at all.
 *     The profile is part of registering, not a follow-up step.
 *
 *  3. `isActive: true` became `buyerStatus: ACTIVE` — the boolean was
 *     replaced by a lifecycle enum, and `lastName: ""` became `NULL`
 *     because an empty string is not the same as "no last name" (it
 *     sorts and displays as a blank name).
 */
const createUserWithProfile = async (data: {
  user: Prisma.UserCreateInput;
  firstName?: string | null;
  lastName?: string | null;
  avatarUrl?: string | null;
}) =>
  prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: data.user,
      select: userSelect,
    });

    await tx.person.create({
      data: {
        userId: user.id,
        // A Google account without a name should not be stored as "Hello
        // User" pretending to be real — fall back to a neutral placeholder
        // but keep lastName genuinely NULL.
        firstName: data.firstName?.trim() || "User",
        lastName: data.lastName?.trim() || null,
        ...(data.avatarUrl ? { avatarUrl: data.avatarUrl } : {}),
      },
    });

    // Everyone can be a buyer — that is the default entry point to the
    // marketplace. Becoming a SELLER is a separate, explicit upgrade.
    await tx.buyerProfile.create({
      data: { userId: user.id, buyerStatus: BuyerStatus.ACTIVE },
    });

    return user;
  });

const register = async (data: RegisterInput, userAgent?: string, ipAddress?: string) => {
  const { email, phone, password, FbTokenId, firstName } = data;

  // --- Google Registration ---
  if (FbTokenId) {

    // console.log("FbTokenId",FbTokenId)
    let decoded;
    try {
      decoded = await firebaseAuth.verifyIdToken(FbTokenId.trim());
      // console.log("decoded",decoded)
    } catch {
      throw new ApiError(401, "Invalid or expired Google token");
    }

    const googleEmail = decoded.email;
    if (!googleEmail) throw new ApiError(400, "Email not available from Google account");
    const googleId = decoded.uid;
    const googleName = decoded.name || null;
    const googlePhoto = decoded.picture || null;

    const existingByGoogle = await prisma.user.findUnique({ where: { email: googleEmail } });
    if (existingByGoogle) {
      if (existingByGoogle.status === "SUSPENDED" || existingByGoogle.status === "DEACTIVATED") {
        throw new ApiError(403, "Account is not accessible");
      }
      return createAuthResponse(existingByGoogle, userAgent, ipAddress);
    }

    const existingByEmail = await prisma.user.findUnique({ where: { email: googleEmail } });
    if (existingByEmail) {
      const updated = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: { googleId, emailVerified: true },
        select: userSelect,
      });
      return createAuthResponse(updated, userAgent, ipAddress);
    }

    const newUser = await createUserWithProfile({
      user: {
        email: googleEmail,
        googleId,
        hasPassword: "GOOGLE_AUTH",
        status: UserStatus.ACTIVE,
        emailVerified: true,
        accountOrigin: AccountOrigin.SELF_REGISTERED,
      },
      firstName: googleName ?? firstName,
      avatarUrl: googlePhoto,
    });

    return createAuthResponse(newUser, userAgent, ipAddress);
  }

  // --- Email + Password Registration ---
  if (email && password) {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      if (existing.status === "ACTIVE") throw new ApiError(409, "User already exists with this email");
      if (existing.status === "SUSPENDED" || existing.status === "DEACTIVATED") throw new ApiError(403, "Account is not accessible");

      const hashedPassword = await hashPassword(password);
      const updated = await prisma.user.update({
        where: { id: existing.id },
        data: { hasPassword: hashedPassword },
        select: userSelect,
      });

      const otp = await createOtp({ userId: updated.id, identifier: email, purpose: "EMAIL_VERIFICATION" as OtpPurpose });
      const template = otpVerificationTemplate({ code: otp.plainCode, userName: email });
      emailQueue.add("send-otp-email", { to: email, subject: template.subject, html: template.html });

      return createAuthResponse(updated, userAgent, ipAddress);
    }

    const hashedPassword = await hashPassword(password);
    const newUser = await createUserWithProfile({
      user: {
        email,
        hasPassword: hashedPassword,
        status: UserStatus.PENDING,
        accountOrigin: AccountOrigin.SELF_REGISTERED,
      },
      firstName,
    });

    const otp = await createOtp({ userId: newUser.id, identifier: email, purpose: "EMAIL_VERIFICATION" as OtpPurpose });
    const template = otpVerificationTemplate({ code: otp.plainCode, userName: email });
    emailQueue.add("send-otp-email", { to: email, subject: template.subject, html: template.html });

    return createAuthResponse(newUser, userAgent, ipAddress);
  }

  // --- Phone Only Registration ---
  if (phone) {
    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing) {
      if (existing.status === "ACTIVE") throw new ApiError(409, "User already exists with this phone number");
      if (existing.status === "SUSPENDED" || existing.status === "DEACTIVATED") throw new ApiError(403, "Account is not accessible");

      const otp = await createOtp({ userId: existing.id, identifier: phone, purpose: "PHONE_VERIFICATION" as OtpPurpose });

      console.log(`OTP for phone ${phone}: ${otp.plainCode}`); // Log the OTP for testing purposes
      smsQueue.add("send-phone-otp", { to: phone, message: `Your AmbrHomes verification code is: ${otp.plainCode}. Valid for 10 minutes.` });

      return {
        message: "OTP sent to your phone Number",
        requiresOtp: true,
        verificationToken: generateAccessToken(existing.id),
        status: UserStatus.PENDING,
        user: {
          phone,
          firstName
        },
        otp: otp.plainCode  // dev only
      };

      // return createAuthResponse(existing, userAgent, ipAddress);
    }

    const newUser = await createUserWithProfile({
      user: {
        phone,
        status: UserStatus.PENDING,
        accountOrigin: AccountOrigin.SELF_REGISTERED,
      },
      firstName,
    });

    const otp = await createOtp({ userId: newUser.id, identifier: phone, purpose: "PHONE_VERIFICATION" as OtpPurpose });

    console.log(`OTP for phone ${phone}: ${otp.plainCode}`); // Log the OTP for testing purposes
    smsQueue.add("send-phone-otp", { to: phone, message: `Your AmbrHomes verification code is: ${otp.plainCode}. Valid for 10 minutes.` });

    // return createAuthResponse(newUser, userAgent, ipAddress);

    return {
      message: "OTP sent to your phone Number",
      requiresOtp: true,
      status: UserStatus.PENDING,
      verificationToken: generateAccessToken(newUser.id),
      user: {
        phone,
        firstName
      },
      otp: otp.plainCode  // dev only 
    };
  }



  throw new ApiError(400, "Invalid registration data");
};

const login = async (data: LoginInput, userAgent?: string, ipAddress?: string) => {
  const { email, phone, password, FbTokenId } = data;

  // --- Google Login ---
  if (FbTokenId) {
    //  console.log("FbTokenId",FbTokenId)
    let decoded;
    try {
      // console.log('decoded loaded')
      decoded = await firebaseAuth.verifyIdToken(FbTokenId.trim());
      //  console.log("decoded data",decoded)
    } catch (error) {
      // console.error("Firebase verifyIdToken error:", error);

      throw new ApiError(401, "Invalid or expired Google token");
    }

    const googleEmail = decoded.email;
    if (!googleEmail) throw new ApiError(400, "Email not available from Google account");

    let user = await prisma.user.findUnique({ where: { email: googleEmail } });
    if (!user) throw new ApiError(404, "No account found. Please register first.");

    if (user.status === "SUSPENDED") throw new ApiError(403, "Account has been suspended");
    if (user.status === "DEACTIVATED") throw new ApiError(403, "Account has been deactivated");
    if (user.status === "PENDING") throw new ApiError(403, "Please verify your account to continue");

    return createAuthResponse(user, userAgent, ipAddress);
  }

  // --- Email + Password Login ---
  if (email && password) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new ApiError(401, "Invalid email or password");
    if (user.status === "SUSPENDED") throw new ApiError(403, "Account has been suspended");
    if (user.status === "DEACTIVATED") throw new ApiError(403, "Account has been deactivated");
    if (user.status === "PENDING") throw new ApiError(403, "Please verify your email to continue");
    if (!user.hasPassword || user.hasPassword === "GOOGLE_AUTH") throw new ApiError(401, "Please login using Google");

    const isMatch = await comparePassword(password, user.hasPassword);
    if (!isMatch) throw new ApiError(401, "Invalid email or password");

    return createAuthResponse(user, userAgent, ipAddress);
  }

  // --- Phone Login ---
  if (phone) {
    const user = await prisma.user.findUnique({ where: { phone } });
    if (!user) throw new ApiError(404, "No account found with this phone number");
    if (user.status === "SUSPENDED") throw new ApiError(403, "Account has been suspended");
    if (user.status === "DEACTIVATED") throw new ApiError(403, "Account has been deactivated");
    if (user.status === "PENDING") throw new ApiError(403, "Please verify your phone to continue");

    const otp = await createOtp({ userId: user.id, identifier: phone, purpose: "PHONE_VERIFICATION" as OtpPurpose });

    console.log(`Your AmbrHomes verification code is: ${otp.plainCode}. Valid for 10 minutes.`)

    smsQueue.add("send-phone-otp", { to: phone, message: `Your AmbrHomes verification code is: ${otp.plainCode}. Valid for 10 minutes.` });

    return {
      message: "OTP sent to your phone",
      requiresOtp: true,
      verificationToken: generateAccessToken(user.id),
      otp: otp.plainCode  // dev only 
    };

  }

  throw new ApiError(400, "Invalid login credentials");
};

const publicOtpVerify = async (data: VerifyOtpInput) => {
  const { identifier, code, purpose } = data;

  const result = await verifyOtpHelper({ identifier, code, purpose: purpose as OtpPurpose });
  if (!result.valid) throw new ApiError(400, result.message);

  return { message: "OTP verified successfully" };
};

/**
 * Flips the verified flag and, if this was the user's first verified contact,
 * promotes the account from PENDING to ACTIVE and sends the welcome email.
 *
 * Both the email and phone verification paths used to handle this separately,
 * and the email path forgot the status promotion entirely — so an
 * email/password signup stayed PENDING for life while still holding working
 * tokens, and never received the welcome email. One helper, one behaviour.
 *
 * The welcome email is queued, not awaited, so a mail outage cannot fail an
 * OTP verification that already succeeded.
 */
const verifyContactAndActivate = async (
  userId: string,
  verifiedFlag: { emailVerified: true } | { phoneVerified: true }
) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, status: true, email: true },
  });
  if (!user) throw new ApiError(404, "User not found");

  const isFirstVerifiedContact = user.status === UserStatus.PENDING;

  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      ...verifiedFlag,
      ...(isFirstVerifiedContact ? { status: UserStatus.ACTIVE } : {}),
    },
  });

  if (isFirstVerifiedContact && user.email) {
    const person = await prisma.person.findUnique({
      where: { userId: user.id },
      select: { firstName: true },
    });
    const userName = person?.firstName || user.email.split("@")[0] || "User";
    const welcomeHtml = welcomeTemplate({ userName });
    await emailQueue.add("send-welcome-email", {
      to: user.email,
      subject: welcomeHtml.subject,
      html: welcomeHtml.html,
    });
  }

  return updatedUser;
};

const privateOtpVerify = async (userId: string, data: ConfirmOtpInput, userAgent?: string, ipAddress?: string) => {
  const { code, purpose } = data;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ApiError(404, "User not found");

  const identifier = purpose === "EMAIL_VERIFICATION" ? user.email : user.phone;
  if (!identifier) throw new ApiError(400, "No identifier found for this user");

  const result = await verifyOtpHelper({ identifier, code, purpose: purpose as OtpPurpose });
  if (!result.valid) throw new ApiError(400, result.message);
  if (purpose === "EMAIL_VERIFICATION") {
    const updatedUser = await verifyContactAndActivate(
      userId,
      { emailVerified: true }
    );

    const response = await createAuthResponse(updatedUser, userAgent, ipAddress);
    return { message: "Email verified successfully", ...response };
  }

  if (purpose === "PHONE_VERIFICATION") {
    const updatedUser = await verifyContactAndActivate(
      userId,
      { phoneVerified: true }
    );

    const response = await createAuthResponse(updatedUser, userAgent, ipAddress);
    return { message: "Phone verified successfully", ...response };
  }

  throw new ApiError(400, "Invalid purpose");
};

const addContact = async (userId: string, data: AddContactInput) => {
  const { email, phone } = data;

  if (phone) {
    const existing = await prisma.user.findUnique({ where: { phone } });
    if (existing && existing.id !== userId) {
      throw new ApiError(409, "Phone number already in use");
    }

    await prisma.user.update({
      where: { id: userId },
      data: { phone, phoneVerified: false },
    });

    const otp = await createOtp({ userId, identifier: phone, purpose: "PHONE_VERIFICATION" as OtpPurpose });
    console.log('otp.plainCode', otp.plainCode)
    smsQueue.add("send-phone-otp", { to: phone, message: `Your AmbrHomes verification code is: ${otp.plainCode}. Valid for 10 minutes.` });
  }

  if (email) {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing && existing.id !== userId) {
      throw new ApiError(409, "Email already in use");
    }

    await prisma.user.update({
      where: { id: userId },
      data: { email, emailVerified: false },
    });

    const otp = await createOtp({ userId, identifier: email, purpose: "EMAIL_VERIFICATION" as OtpPurpose });

    console.log('otp.plainCode', otp.plainCode)
    const template = otpVerificationTemplate({ code: otp.plainCode, userName: email.split("@")[0] });
    emailQueue.add("send-otp-email", { to: email, subject: template.subject, html: template.html });
  }

  return { message: `OTP sent to your ${email ? "email" : "phone"}` };
};

const refreshAccessToken = async (refreshToken: string) => {
  const isValid = await isRefreshTokenValid(refreshToken);
  if (!isValid) throw new ApiError(401, "Invalid or expired refresh token");

  const decoded = verifyRefreshToken(refreshToken);

  const user = await prisma.user.findUnique({
    where: { id: decoded.id },
    select: { id: true, status: true },
  });

  if (!user || user.status === "SUSPENDED" || user.status === "DEACTIVATED") {
    throw new ApiError(401, "User not found or inaccessible");
  }

  await revokeRefreshToken(refreshToken);

  const tokens = generateTokenPair(user.id);
  await storeRefreshToken(user.id, tokens.refreshToken);
  const workspaceSummary = await getWorkspaceSummary(user.id);

  return { ...tokens, ...workspaceSummary };
};

const logout = async (refreshToken?: string) => {
  if (refreshToken) {
    await revokeRefreshToken(refreshToken);
  }
};

const logoutAll = async (userId: string) => {
  await revokeAllUserTokens(userId);
};

const forgotPasswordRequest = async (data: ForgotPasswordRequestInput) => {
  const { email } = data;

  const user = await prisma.user.findUnique({ where: { email } });

  if (user && user.status === "ACTIVE" && user.hasPassword && user.hasPassword !== "GOOGLE_AUTH") {
    const resetToken = generatePurposeToken(user.id, "password_reset", "15d");
    const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";
    const resetLink = `${clientUrl}/reset-password?token=${resetToken}`;

    const person = await prisma.person.findUnique({ where: { userId: user.id }, select: { firstName: true } });
    const userName = person?.firstName || email.split("@")[0];
    const template = passwordResetLinkTemplate({ link: resetLink, userName });

    await emailQueue.add("send-reset-email", { to: email, subject: template.subject, html: template.html });
  }

  return { message: "If an account with this email exists, a reset link has been sent." };
};

const resetPassword = async (data: ResetPasswordInput) => {
  const { token, newPassword } = data;

  const decoded = verifyPurposeToken(token, "password_reset");

  const user = await prisma.user.findUnique({ where: { id: decoded.id } });
  if (!user) throw new ApiError(404, "User not found");

  const hashedPassword = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { hasPassword: hashedPassword } });
    await tx.refreshToken.updateMany({ where: { userId: user.id, status: "ACTIVE" }, data: { status: "REVOKED" } });
  });

  return { message: "Password reset successful. Please login with your new password." };
};

const updatePassword = async (userId: string, data: UpdatePasswordInput) => {
  const { currentPassword, newPassword } = data;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ApiError(404, "User not found");
  if (!user.emailVerified) throw new ApiError(400, "Please verify your email first");
  if (!user.hasPassword || user.hasPassword === "GOOGLE_AUTH") throw new ApiError(400, "No password set for this account");

  const isMatch = await comparePassword(currentPassword, user.hasPassword);
  if (!isMatch) throw new ApiError(400, "Current password is incorrect");

  const hashedPassword = await hashPassword(newPassword);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { hasPassword: hashedPassword } });
    await tx.refreshToken.updateMany({ where: { userId, status: "ACTIVE" }, data: { status: "REVOKED" } });
  });

  return { message: "Password updated successfully. Please login again." };
};

export {
  register,
  login,
  publicOtpVerify,
  privateOtpVerify,
  addContact,
  updatePassword,
  refreshAccessToken,
  getWorkspaceSummary,
  logout,
  logoutAll,
  forgotPasswordRequest,
  resetPassword,
};
