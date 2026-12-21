'use client';
import React, {useState} from 'react';
import {Autocomplete, Box, Button, Checkbox, FormControlLabel, Stack, TextField, Typography} from "@mui/material";
import {toast} from "react-toastify";
import {deleteTmuNotices, replaceTmuNotices} from "@/actions/tmu";
import FacilityPicker from "@/components/Tmu/FacilityPicker";
import NoticeText from "@/components/Tmu/NoticeText";
import {useNow} from "@/hooks/useNow";
import type {SaveNotices} from "@/hooks/useTmuNotices";
import {parseEndTime, parseNotice} from "@/lib/ntml";
import {socket} from "@/lib/socket";
import {fillTemplate, findNoticesAbout, TMU_TEMPLATES, TmuTemplate} from "@/lib/tmuTemplates";
import type {TmuNoticeWithFacilities} from "@/types";

const getFacilityIds = (notices: TmuNoticeWithFacilities[]) =>
    notices.flatMap(({broadcastedFacilities}) => broadcastedFacilities.map(({id}) => id));

/**
 * Sends messages to the queue of facilities and controllers, typed or from a template. The recipients stay selected for
 * the next message.
 */
export default function MessageBar({facilityIds, recipients, onRecipientsChange, notices, saveNotices}: {
    facilityIds: string[],
    recipients: string[],
    onRecipientsChange: (recipients: string[]) => void,
    notices: TmuNoticeWithFacilities[],
    saveNotices: SaveNotices,
}) {

    const now = useNow(10 * 1000);
    const [message, setMessage] = useState('');
    const [template, setTemplate] = useState<TmuTemplate>();
    const [values, setValues] = useState<Record<string, string>>({});
    const [isNotice, setIsNotice] = useState(false);
    const [isSending, setIsSending] = useState(false);
    // Templates address everyone if nobody is selected. That must not stay for the next message.
    const [isAllSuggested, setIsAllSuggested] = useState(false);

    // Text from a template still replaces or removes the same notice after it was edited.
    const [edited, setEdited] = useState<Pick<TmuTemplate, 'notice'> & { subject?: string }>();

    const filled = template && fillTemplate(template, values, now ?? 0);
    const {subject, notice: noticeAction} = template ? {subject: filled?.subject, notice: template.notice} : edited ?? {};
    const affectedNotices = noticeAction === 'remove' || isNotice ? findNoticesAbout(subject, notices) : [];

    // Facilities that have the old notice keep getting it: the message may only go to some of them, but it is still in force.
    const recipientFacilityIds = recipients.filter((id) => facilityIds.includes(id));
    const noticeFacilityIds = [...new Set([...recipientFacilityIds, ...getFacilityIds(affectedNotices)])];
    const otherFacilityIds = noticeFacilityIds.filter((id) => !recipientFacilityIds.includes(id));

    const isEveryone = facilityIds.every((id) => recipients.includes(id));

    const changeRecipients = (ids: string[]) => {
        setIsAllSuggested(false);
        onRecipientsChange(ids);
    }

    const openTemplate = (newTemplate: TmuTemplate) => {
        // Keep what was typed, for example the airport when changing from a ground stop to a delay program.
        setTemplate(newTemplate);
        setEdited(undefined);
        setIsNotice(newTemplate.notice === 'post');
        if (recipients.length === 0) {
            onRecipientsChange(facilityIds);
            setIsAllSuggested(true);
        }
    }

    const reset = () => {
        setTemplate(undefined);
        setEdited(undefined);
        setValues({});
        setMessage('');
        setIsNotice(false);
        if (isAllSuggested && isEveryone) changeRecipients([]);
    }

    const editText = () => {
        setMessage(filled?.text ?? '');
        setEdited({subject, notice: noticeAction});
        setTemplate(undefined);
    }

    /** Posts, replaces, or removes the notice that belongs to the message. Returns false if that failed. */
    const saveNotice = async (text: string, expiresAt: Date | null) => {
        const ids = affectedNotices.map(({id}) => id);
        if (isNotice) {
            return saveNotices(() => replaceTmuNotices(ids, {message: text, expiresAt, facilityIds: noticeFacilityIds}), noticeFacilityIds);
        }
        return ids.length === 0 || saveNotices(() => deleteTmuNotices(ids), getFacilityIds(affectedNotices));
    }

    const send = async (e: React.FormEvent) => {
        e.preventDefault();
        const result = template && fillTemplate(template, values);
        const text = (result?.text ?? message).trim();

        if (!text) return;
        if (result?.problem) {
            toast.error(`Check "${result.problem}".`);
            return;
        }
        if (recipients.length === 0) {
            toast.error('Pick who gets the message.');
            return;
        }
        if (isNotice && noticeFacilityIds.length === 0) {
            toast.error('A notice needs at least one facility.');
            return;
        }
        // Otherwise the message would go out whenever the connection is back, which may be too late.
        if (!socket.connected) {
            toast.error('Not sent: there is no realtime connection.');
            return;
        }

        // First the notice: if it can't be saved, nothing goes out and the text stays for another try.
        setIsSending(true);
        const expiresAt = result ? result.expiresAt : parseEndTime(parseNotice(text).endTime) ?? null;
        const isSaved = await saveNotice(text, expiresAt);
        setIsSending(false);
        if (!isSaved) return;

        if (!socket.connected) {
            // The notice is done, so another try only sends the message.
            setIsNotice(false);
            toast.error('The message was not sent: there is no realtime connection.');
            return;
        }

        for (const recipient of isEveryone ? ['*'] : recipients) {
            socket.emit(`msg-${recipient}`, text);
        }
        toast.success(`Sent to ${isEveryone ? 'all' : recipients.join(', ')}.`);
        reset();
    }

    return (
        <Box component="form" aria-label="Message" onSubmit={send} sx={{border: 1, p: 1,}}>
            <Typography variant="h6">MESSAGE</Typography>
            <Box sx={{display: 'flex', flexWrap: 'wrap', gap: 0.5, mb: 0.5,}}>
                {TMU_TEMPLATES.map((option) => (
                    <Button key={option.label} size="small" color={option.notice === 'remove' ? 'success' : 'warning'}
                            variant={option === template ? 'contained' : 'outlined'} sx={{py: 0, px: 0.75, fontSize: 12,}}
                            aria-pressed={option === template}
                            onClick={() => option === template ? reset() : openTemplate(option)}>{option.label}</Button>
                ))}
            </Box>
            <FacilityPicker allIds={facilityIds} value={recipients} onChange={changeRecipients}
                            label="To facilities or CIDs" allowOther/>
            {template ? (
                <>
                    <Stack key={template.label} direction="row" spacing={1} sx={{mt: 0.5,}}>
                        {template.fields.map(({name, label, initial = '', options = [], isTime, placeholder}, index) => (
                            <Autocomplete
                                key={name}
                                freeSolo
                                disableClearable
                                fullWidth
                                size="small"
                                options={options}
                                filterOptions={(all) => all}
                                inputValue={values[name] ?? initial}
                                onInputChange={(event, value) => event && setValues((current) => ({
                                    ...current,
                                    [name]: value.toUpperCase(),
                                }))}
                                renderInput={(params) => (
                                    <TextField {...params} variant="standard" color="warning" label={label} autoFocus={index === 0}
                                               placeholder={isTime ? '2330 or +30' : placeholder}/>
                                )}
                            />
                        ))}
                    </Stack>
                    <Typography data-testid="preview" fontSize={14} fontWeight="bold"
                                color={filled?.problem ? 'darkgray' : 'orange'} sx={{mt: 1, overflowWrap: 'anywhere',}}>
                        {filled && (filled.problem ? filled.text : <NoticeText text={filled.text}/>)}
                    </Typography>
                </>
            ) : (
                <TextField variant="standard" color="warning" size="small" fullWidth label="Message" autoComplete="off" value={message}
                           onChange={(e) => setMessage(e.target.value)} sx={{mt: 0.5,}}/>
            )}
            {affectedNotices.map(({id, message: noticeMessage}) => (
                <Typography key={id} fontSize={12} color="darkgray">
                    {noticeAction === 'remove' ? 'Removes' : 'Replaces'} the notice: {noticeMessage}
                </Typography>
            ))}
            {isNotice && otherFacilityIds.length > 0 && <Typography fontSize={12} color="darkgray">
                The new notice also stays at: {otherFacilityIds.join(', ')}
            </Typography>}
            <Stack direction="row" spacing={1} alignItems="center" sx={{mt: 0.5,}}>
                <Box sx={{flex: 1,}}>
                    {noticeAction !== 'remove' &&
                        <FormControlLabel label="Also post as a notice" slotProps={{typography: {fontSize: 13,}}}
                                          control={<Checkbox size="small" color="warning" sx={{py: 0,}} checked={isNotice}
                                                             onChange={(e) => setIsNotice(e.target.checked)}/>}/>}
                </Box>
                {template && <Button size="small" color="inherit" onClick={editText}>Edit text</Button>}
                {(template || edited) && <Button size="small" color="inherit" onClick={reset}>Cancel</Button>}
                <Button type="submit" variant="contained" size="small" loading={isSending}>Send</Button>
            </Stack>
        </Box>
    );
}
