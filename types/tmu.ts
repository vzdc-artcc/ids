import type {TmuNotice} from "@/generated/prisma/client";

export type TmuNoticeWithFacilities = TmuNotice & {
    broadcastedFacilities: { id: string }[],
}
