/**
 * Registration Stepper - Container Component
 * Manages the multi-step registration flow
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import PhoneVerification from './PhoneVerification';
import BasicInfoForm from './BasicInfoForm';
import PhotoUpload from './PhotoUpload';
import type { RegisterStep3Response } from '../../../services/api/types';

export const RegistrationStepper: React.FC = () => {
    const router = useRouter();
    const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
    const [sessionId, setSessionId] = useState<string>('');

    const handleStep1Success = (newSessionId: string) => {
        setSessionId(newSessionId);
        setCurrentStep(2);
    };

    const handleStep2Success = (newSessionId: string) => {
        setSessionId(newSessionId);
        setCurrentStep(3);
    };

    const handleRegistrationComplete = (response: RegisterStep3Response) => {
        // Registration successful - navigate to main app
        console.log('Registration complete:', response.user);
        // TODO: Navigate to appropriate screen after registration
        router.replace('/(app)' as any);
    };

    const goBack = () => {
        if (currentStep > 1) {
            setCurrentStep((prev) => (prev - 1) as 1 | 2 | 3);
        }
    };

    return (
        <View style={styles.container}>
            {/* Progress Indicator */}
            <View style={styles.progressContainer}>
                <View style={styles.progressBar}>
                    <View style={[styles.progressFill, { width: `${(currentStep / 3) * 100}%` }]} />
                </View>
                <Text style={styles.progressText}>Step {currentStep} of 3</Text>
            </View>

            {/* Current Step */}
            {currentStep === 1 && <PhoneVerification onSuccess={handleStep1Success} />}

            {currentStep === 2 && (
                <BasicInfoForm sessionId={sessionId} onSuccess={handleStep2Success} onBack={goBack} />
            )}

            {currentStep === 3 && (
                <PhotoUpload
                    sessionId={sessionId}
                    onSuccess={handleRegistrationComplete}
                    onBack={goBack}
                />
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    progressContainer: {
        padding: 20,
        paddingBottom: 0,
    },
    progressBar: {
        height: 4,
        backgroundColor: '#e0e0e0',
        borderRadius: 2,
        marginBottom: 8,
    },
    progressFill: {
        height: '100%',
        backgroundColor: '#007AFF',
        borderRadius: 2,
    },
    progressText: {
        fontSize: 12,
        color: '#666',
        textAlign: 'center',
    },
});

export default RegistrationStepper;
