/**
 * Basic Info Form Component - Step 2 of Registration
 * Collects user's basic information (name, age, email, NID)
 */

import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView } from 'react-native';
import { UserService } from '../../../services/api';
import type { RegisterStep2Response } from '../../../services/api/types';

interface BasicInfoFormProps {
    sessionId: string;
    onSuccess: (sessionId: string) => void;
    onBack: () => void;
}

export const BasicInfoForm: React.FC<BasicInfoFormProps> = ({ sessionId, onSuccess, onBack }) => {
    const [name, setName] = useState('');
    const [age, setAge] = useState('');
    const [email, setEmail] = useState('');
    const [nid, setNID] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleContinue = async () => {
        // Validation
        if (!name.trim()) {
            setError('Please enter your name');
            return;
        }

        if (!age.trim()) {
            setError('Please enter your age');
            return;
        }

        const ageNum = parseInt(age);
        if (isNaN(ageNum) || ageNum < 13 || ageNum > 120) {
            setError('Please enter a valid age (13-120)');
            return;
        }

        if (!email.trim()) {
            setError('Please enter your email');
            return;
        }

        // Basic email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            setError('Please enter a valid email address');
            return;
        }

        setLoading(true);
        setError(null);

        try {
            const response: RegisterStep2Response = await UserService.registerStep2({
                session_id: sessionId,
                name: name.trim(),
                age: ageNum,
                email: email.trim(),
                nid: nid.trim() || undefined,
            });

            // Success - move to next step
            onSuccess(response.session_id);
        } catch (err: any) {
            setError(err.message || 'Failed to save information. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <ScrollView style={styles.container}>
            <Text style={styles.title}>Basic Information</Text>
            <Text style={styles.subtitle}>Tell us a bit about yourself</Text>

            {error && (
                <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Full Name *</Text>
                <TextInput
                    style={styles.input}
                    placeholder="John Doe"
                    value={name}
                    onChangeText={(text) => {
                        setName(text);
                        setError(null);
                    }}
                    autoCapitalize="words"
                    editable={!loading}
                />
            </View>

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Age *</Text>
                <TextInput
                    style={styles.input}
                    placeholder="25"
                    value={age}
                    onChangeText={(text) => {
                        setAge(text);
                        setError(null);
                    }}
                    keyboardType="number-pad"
                    maxLength={3}
                    editable={!loading}
                />
            </View>

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Email Address *</Text>
                <TextInput
                    style={styles.input}
                    placeholder="john@example.com"
                    value={email}
                    onChangeText={(text) => {
                        setEmail(text);
                        setError(null);
                    }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    editable={!loading}
                />
            </View>

            <View style={styles.inputContainer}>
                <Text style={styles.label}>National ID (Optional)</Text>
                <TextInput
                    style={styles.input}
                    placeholder="1234-5678-9012"
                    value={nid}
                    onChangeText={(text) => {
                        setNID(text);
                        setError(null);
                    }}
                    editable={!loading}
                />
                <Text style={styles.hint}>Your citizenship number or national ID</Text>
            </View>

            <View style={styles.buttonContainer}>
                <TouchableOpacity
                    style={[styles.buttonSecondary, loading && styles.buttonDisabled]}
                    onPress={onBack}
                    disabled={loading}
                >
                    <Text style={styles.buttonSecondaryText}>Back</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.button, loading && styles.buttonDisabled]}
                    onPress={handleContinue}
                    disabled={loading}
                >
                    {loading ? (
                        <ActivityIndicator color="#fff" />
                    ) : (
                        <Text style={styles.buttonText}>Continue</Text>
                    )}
                </TouchableOpacity>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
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
    buttonContainer: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
        marginBottom: 40,
    },
    button: {
        flex: 1,
        backgroundColor: '#007AFF',
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
    },
    buttonSecondary: {
        flex: 1,
        backgroundColor: '#f0f0f0',
        padding: 16,
        borderRadius: 8,
        alignItems: 'center',
    },
    buttonDisabled: {
        backgroundColor: '#ccc',
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    buttonSecondaryText: {
        color: '#333',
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

export default BasicInfoForm;
