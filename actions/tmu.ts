'use server';

import {z} from "zod";
import {log} from "@/actions/log";
import type {NoticeFacility} from "@/lib/ntml";
import prisma from "@/lib/prisma";
import {requireSession} from "@/lib/session";
import type {TmuNoticeWithFacilities} from "@/types";

const noticeZ = z.object({
    message: z.string().trim().min(1, "Message is required"),
    original: z.string().optional(),
    expiresAt: z.date().nullable(),
    facilityIds: z.array(z.string()).min(1, "At least one facility must be selected"),
});

export type NoticeInput = z.infer<typeof noticeZ>;

const includeFacilities = {
    broadcastedFacilities: {
        select: {
            id: true,
        },
        orderBy: {
            id: 'asc',
        },
    },
} as const;

const toIds = (ids: string[]) => ids.map((id) => ({id}));

export const fetchSingleTmu = async (facilityId: string) => {
    await requireSession();

    return prisma.tmuNotice.findMany({
        where: {
            broadcastedFacilities: {
                some: {
                    id: facilityId,
                },
            },
        },
        orderBy: {
            order: 'asc',
        },
    });
}

export const fetchTmuNotices = async (): Promise<TmuNoticeWithFacilities[]> => {
    await requireSession();

    return prisma.tmuNotice.findMany({
        orderBy: {
            order: 'asc',
        },
        include: includeFacilities,
    });
}

export const fetchNoticeFacilities = async (): Promise<NoticeFacility[]> => {
    await requireSession();

    const facilities = await prisma.facility.findMany({
        select: {
            id: true,
            airport: {
                select: {
                    icao: true,
                    iata: true,
                    primaryRadar: {select: {facilityId: true}},
                    radars: {select: {facilityId: true}},
                },
            },
            radar: {select: {identifier: true}},
        },
        orderBy: {
            id: 'asc',
        },
    });

    return facilities.map(({id, airport, radar}) => ({
        id,
        names: [...new Set([id, airport?.icao, airport?.iata, radar?.identifier].flatMap((name) => name ? [name.toUpperCase()] : []))],
        relatedIds: [
            // The areas of a TRACON, such as PCT-CHP for PCT
            ...facilities.filter((other) => other.id.startsWith(`${id}-`)).map((other) => other.id),
            ...(airport ? [airport.primaryRadar, ...airport.radars].flatMap((r) => r ? [r.facilityId] : []) : []),
        ],
    }));
}

/** Publishes notices after the existing ones, all or none. */
export const createTmuNotices = async (notices: NoticeInput[]) => {
    await requireSession();

    const result = z.array(noticeZ).safeParse(notices);
    if (!result.success) {
        return {errors: result.error.issues};
    }

    const {_max} = await prisma.tmuNotice.aggregate({_max: {order: true}});
    const firstOrder = (_max.order ?? 0) + 1;

    await prisma.$transaction(result.data.map(({facilityIds, ...data}, index) => prisma.tmuNotice.create({
        data: {
            ...data,
            order: firstOrder + index,
            broadcastedFacilities: {
                connect: toIds(facilityIds),
            },
        },
    })));

    await log("CREATE", "TMU_NOTICE", `Created TMU Notices: ${result.data.map(({message}) => message).join(' | ')}`);

    return {};
}

/**
 * Publishes a notice in place of these ones, all or nothing. It takes the position of the first one that still exists, or
 * goes last if none does.
 */
export const replaceTmuNotices = async (ids: string[], notice: NoticeInput) => {
    await requireSession();

    const result = noticeZ.safeParse(notice);
    if (!result.success) {
        return {errors: result.error.issues};
    }

    const {facilityIds, original, ...data} = result.data;
    const replaced = await prisma.$transaction(async (tx) => {
        const current = await tx.tmuNotice.findFirst({where: {id: {in: ids}}, orderBy: {order: 'asc'}, select: {id: true}});
        await tx.tmuNotice.deleteMany({where: {id: {in: ids.filter((id) => id !== current?.id)}}});

        if (current) {
            await tx.tmuNotice.update({
                where: {id: current.id},
                data: {...data, original: original ?? null, broadcastedFacilities: {set: toIds(facilityIds)}},
            });
        } else {
            const {_max} = await tx.tmuNotice.aggregate({_max: {order: true}});
            await tx.tmuNotice.create({
                data: {...data, original, order: (_max.order ?? 0) + 1, broadcastedFacilities: {connect: toIds(facilityIds)}},
            });
        }
        return !!current;
    });

    await log(replaced ? "UPDATE" : "CREATE", "TMU_NOTICE", `${replaced ? 'Updated' : 'Created'} TMU Notice ${data.message}`);

    return {};
}

export const updateTmuNotice = async (id: string, notice: NoticeInput) => {
    await requireSession();

    const result = noticeZ.safeParse(notice);
    if (!result.success) {
        return {errors: result.error.issues};
    }

    const {facilityIds, original, ...data} = result.data;
    await prisma.tmuNotice.update({
        where: {id},
        data: {
            ...data,
            original: original ?? null,
            broadcastedFacilities: {
                set: toIds(facilityIds),
            },
        },
    });

    await log("UPDATE", "TMU_NOTICE", `Updated TMU Notice ${data.message}`);

    return {};
}

export const deleteTmuNotices = async (ids: string[]) => {
    await requireSession();

    const where = {id: {in: ids}};
    const [notices] = await prisma.$transaction([
        prisma.tmuNotice.findMany({where, select: {message: true}}),
        prisma.tmuNotice.deleteMany({where}),
    ]);

    await log("DELETE", "TMU_NOTICE", `Deleted TMU Notices: ${notices.map(({message}) => message).join(' | ')}`);
}

/** Saves the order of the notices. Notices that were deleted in the meantime are skipped. */
export const updateTmuOrder = async (ids: string[]) => {
    await requireSession();

    await prisma.$transaction(ids.map((id, order) => prisma.tmuNotice.updateMany({
        where: {id},
        data: {order},
    })));

    await log("UPDATE", "TMU_NOTICE", `Updated TMU order`);
}
