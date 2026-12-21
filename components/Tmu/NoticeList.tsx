'use client';
import React, {useState} from 'react';
import {Box, ButtonBase, Checkbox, IconButton, Stack, Typography} from "@mui/material";
import {ArrowDownward, ArrowUpward} from "@mui/icons-material";
import {deleteTmuNotices, updateTmuOrder} from "@/actions/tmu";
import ConfirmButton from "@/components/Tmu/ConfirmButton";
import NoticeEditor from "@/components/Tmu/NoticeEditor";
import NoticeText from "@/components/Tmu/NoticeText";
import {useNow} from "@/hooks/useNow";
import type {SaveNotices} from "@/hooks/useTmuNotices";
import {formatZuluDate} from "@/lib/date";
import {isNoticeExpired, sortNotices} from "@/lib/ntml";
import type {TmuNoticeWithFacilities} from "@/types";

const getFacilityIds = (notices: TmuNoticeWithFacilities[]) =>
    notices.flatMap(({broadcastedFacilities}) => broadcastedFacilities.map(({id}) => id));

/** The published notices, in the order that the controllers see them. */
export default function NoticeList({notices: allNotices, allIds, saveNotices}: {
    notices: TmuNoticeWithFacilities[],
    allIds: string[],
    saveNotices: SaveNotices,
}) {

    const now = useNow(10 * 1000);
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [editedId, setEditedId] = useState<string>();
    const [isSaving, setIsSaving] = useState(false);

    const notices = sortNotices(allNotices, now);
    const selected = notices.filter(({id}) => selectedIds.includes(id));
    const expired = notices.filter((notice) => isNoticeExpired(notice, now));
    const activeCount = notices.length - expired.length;

    const remove = (removed: TmuNoticeWithFacilities[]) =>
        saveNotices(() => deleteTmuNotices(removed.map(({id}) => id)), getFacilityIds(removed));

    const move = async (index: number, newIndex: number) => {
        const moved = notices.toSpliced(index, 1).toSpliced(newIndex, 0, notices[index]);
        setIsSaving(true);
        await saveNotices(() => updateTmuOrder(moved.map(({id}) => id)), getFacilityIds([notices[index], notices[newIndex]]));
        setIsSaving(false);
    }

    const handleSelect = (id: string, isSelected: boolean) =>
        setSelectedIds((ids) => isSelected ? [...ids, id] : ids.filter((selectedId) => selectedId !== id));

    return (
        <Box role="group" aria-label="Notices" sx={{border: 1, p: 1,}}>
            <Stack direction="row" spacing={1} alignItems="center">
                <Typography variant="h6" sx={{flex: 1,}}>NOTICES ({activeCount})</Typography>
                {expired.length > 0 &&
                    <ConfirmButton onConfirm={() => remove(expired)}>Clear expired ({expired.length})</ConfirmButton>}
                {selected.length > 0 &&
                    <ConfirmButton onConfirm={() => remove(selected)}>Delete selected ({selected.length})</ConfirmButton>}
            </Stack>
            {notices.length === 0 && <Typography>No notices.</Typography>}
            {notices.map((notice, index) => {
                const {id, message, original, expiresAt, broadcastedFacilities} = notice;
                if (id === editedId) {
                    return <NoticeEditor key={id} notice={notice} allIds={allIds} now={now} saveNotices={saveNotices}
                                         onClose={() => setEditedId(undefined)}/>;
                }

                const isExpired = isNoticeExpired(notice, now);
                const facilityIds = broadcastedFacilities.map((facility) => facility.id);

                return (
                    <Box key={id} role="row" aria-label={message} sx={{
                        display: 'grid',
                        gridTemplateColumns: '24px minmax(0, 1fr) 84px 46px 22px 22px 24px',
                        columnGap: 0.5,
                        alignItems: 'center',
                        minHeight: 26,
                        fontFamily: 'fontFamily',
                        fontSize: 13,
                        borderTop: '1px solid #333',
                    }}>
                        <Checkbox size="small" color="warning" sx={{p: 0,}} checked={selectedIds.includes(id)}
                                  onChange={(e) => handleSelect(id, e.target.checked)}
                                  slotProps={{input: {'aria-label': `Select ${message}`}}}/>
                        <ButtonBase title={original ? `${original}\n\nClick to edit` : 'Click to edit'} onClick={() => setEditedId(id)} sx={{
                            display: 'block',
                            textAlign: 'left',
                            font: 'inherit',
                            color: isExpired ? 'gray' : 'orange',
                            overflowWrap: 'anywhere',
                            whiteSpace: 'pre-line',
                        }}>{isExpired ? message : <NoticeText text={message}/>}</ButtonBase>
                        <Box title={facilityIds.join(', ')}>
                            {facilityIds.length === allIds.length ? 'ALL' : facilityIds[0]}
                            {facilityIds.length > 1 && facilityIds.length < allIds.length && ` +${facilityIds.length - 1}`}
                        </Box>
                        <Box sx={{color: isExpired ? '#ff5252' : 'darkgray',}}>
                            {isExpired ? 'EXP' : expiresAt && formatZuluDate(expiresAt, true)}
                        </Box>
                        <IconButton size="small" sx={{p: 0,}} disabled={isSaving || isExpired || index === 0}
                                    aria-label={`Move up ${message}`} onClick={() => move(index, index - 1)}>
                            <ArrowUpward fontSize="small"/>
                        </IconButton>
                        <IconButton size="small" sx={{p: 0,}} disabled={isSaving || isExpired || index >= activeCount - 1}
                                    aria-label={`Move down ${message}`} onClick={() => move(index, index + 1)}>
                            <ArrowDownward fontSize="small"/>
                        </IconButton>
                        <ConfirmButton aria-label={`Delete ${message}`} title="Delete" sx={{p: 0, minWidth: 24,}}
                                       onConfirm={() => remove([notice])}>X</ConfirmButton>
                    </Box>
                );
            })}
        </Box>
    );
}
