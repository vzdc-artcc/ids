import React from 'react';
import MetarProvider from "@/components/Providers/MetarProvider";
import TrainingModeProvider from "@/components/Providers/TrainingModeProvider";

export default function Layout({children}: { children: React.ReactNode }) {
    return (
        <TrainingModeProvider trainingMode={process.env.TRAINING_MODE === 'true'}>
            <MetarProvider>
                {children}
            </MetarProvider>
        </TrainingModeProvider>
    );
}
