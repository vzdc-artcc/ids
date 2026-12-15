'use client';
import React, {createContext, useContext} from 'react';

const TrainingModeContext = createContext(false);

/** In training mode, live network data (METARs, online controllers, SUA) is not shown. */
export const useTrainingMode = () => useContext(TrainingModeContext);

export default function TrainingModeProvider({trainingMode, children}: {
    trainingMode: boolean,
    children: React.ReactNode
}) {
    return (
        <TrainingModeContext value={trainingMode}>
            {children}
        </TrainingModeContext>
    );
}
