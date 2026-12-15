'use client';
import React from 'react';
import {fetchConflictAlerts} from "@/actions/conflictProbing";
import AlertsWindow from "@/components/ConflictProbing/AlertsWindow";
import {useServerQuery} from "@/hooks/useServerQuery";

export default function ConflictAlerts() {
    const {data: alerts = []} = useServerQuery('conflict-alerts', fetchConflictAlerts, {interval: 5000});

    return <AlertsWindow alerts={alerts}/>;
}
