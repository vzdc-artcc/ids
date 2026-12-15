import type {Prisma, User} from "@/generated/prisma/client";

/** The only user fields that may be sent to other controllers (no email). */
export const publicUserSelect = {
    id: true,
    cid: true,
    firstName: true,
    lastName: true,
    fullName: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Pick<User, keyof typeof publicUserSelect>;
