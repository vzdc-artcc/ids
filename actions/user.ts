'use server';

import prisma from "@/lib/prisma";
import {publicUserSelect} from "@/lib/publicUser";

export const fetchAllUsers = async () => {
    return prisma.user.findMany({
        select: publicUserSelect,
    });
}
