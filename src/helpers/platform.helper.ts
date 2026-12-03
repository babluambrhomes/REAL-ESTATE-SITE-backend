import prisma from "../config/prisma";
import { ApiError } from "../utils";

export const PLATFORM_SINGLETON_KEY = "MAIN";
export const DEFAULT_PLATFORM_NAME = "Platform";

export interface PlatformIdentity {
  id: string;
  name: string;
  ownerId: string;
}

const platformSelect = {
  id: true,
  name: true,
  ownerId: true,
} as const;

const getPlatform = async (): Promise<PlatformIdentity | null> =>
  prisma.platform.findUnique({
    where: { singletonKey: PLATFORM_SINGLETON_KEY },
    select: platformSelect,
  });

const getPlatformOrThrow = async (): Promise<PlatformIdentity> => {
  const platform = await getPlatform();

  if (!platform) {
    throw new ApiError(
      503,
      "Platform is not initialized. Run the database bootstrap before using platform features."
    );
  }

  return platform;
};

const getPlatformId = async (): Promise<string> =>
  (await getPlatformOrThrow()).id;

const getPlatformName = (): string =>
  process.env.PLATFORM_NAME?.trim() || DEFAULT_PLATFORM_NAME;

export { getPlatform, getPlatformOrThrow, getPlatformId, getPlatformName };
