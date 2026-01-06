/**
 * Phone Verification Component - Step 1 of Registration
 * Handles phone number input and OTP verification
 */

import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { UserService } from '../app/services/api';
import type { RegisterStep1Response } from '../app/services/api/types';

interface PhoneVerificationProps {
    onSuccess: (sessionId: string) => void;
}

export const PhoneVerification: React.FC<PhoneVerificationProps> = ({ onSuccess }) => {
    const [phoneNumber, setPhoneNumber] = useState('');
    const [otp, setOTP] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleVerify = async () => {
        // Validation
        if (!phoneNumber.trim()) {
            setError('Please enter your phone number');
            return;
        }

        if (!otp.trim()) {
            setError('Please enter the OTP');
            return;
        }

        const otpNum = parseInt(otp);
        if (isNaN(otpNum)) {
            setError('OTP must be a number');
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const response: RegisterStep1Response = await UserService.registerStep1({
                phone_number: phoneNumber,
                otp: otpNum,
            });

            // Success - move to next step
            onSuccess(response.session_id);
        } catch (err: any) {
            setError(err.message || 'Verification failed. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Phone Verification</Text>
            <Text style={styles.subtitle}>Enter your phone number and OTP to continue</Text>

            {error && (
                <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Phone Number</Text>
                <TextInput
                    style={styles.input}
                    placeholder="+977 9812345678"
                    value={phoneNumber}
                    onChangeText={(text) => {
                        setPhoneNumber(text);
                        setError(null);
                    }}
                    keyboardType="phone-pad"
                    autoCapitalize="none"
                    editable={!loading}
                />
            </View>

            <View style={styles.inputContainer}>
                <Text style={styles.label}>OTP Code</Text>
                <TextInput
                    style={styles.input}
                    placeholder="1234"
                    value={otp}
                    onChangeText={(text) => {
                        setOTP(text);
                        setError(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={4}
                    editable={!loading}
                />
                <Text style={styles.hint}>Enter OTP sent to your phone</Text>
            </View>

            <TouchableOpacity
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleVerify}
                disabled={loading}
            >
                {loading ? (
                    <ActivityIndicator color="#fff" />
                ) : (
                    <Text style={styles.buttonText}>Verify & Continue</Text>
                )}
            </TouchableOpacity>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        padding: 20,
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 8,
        color: '#1a1a1a',
    },
    subtitle: {
        fontSize: 14,
        color: '#666',
        marginBottom: 24,
    },
    inputContainer: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 8,
        color: '#333',
    },
    input: {
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 8,
        padding: 12,
        fontSize: 16,
        backgroundColor: '#fff',
    },
    hint: {
        fontSize: 12,
        color: '#999',
        marginTop: 4,
    },
    button: {
        backgroundColor: '#007AFF',
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        backgroundColor: '#ccc',
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    errorContainer: {
        backgroundColor: '#fee',
        padding: 12,
        borderRadius: 8,
        marginBottom: 16,
    },
    errorText: {
        color: '#c33',
        fontSize: 14,
    },
});

export default PhoneVerification;
