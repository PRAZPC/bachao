/**
 * Verification Status Badge Component
 * Displays citizen verification status with appropriate styling
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import type { CitizenVerificationStatus } from '../app/services/api/types';

interface VerificationStatusBadgeProps {
    status: CitizenVerificationStatus;
    size?: 'small' | 'medium' | 'large';
}

export const VerificationStatusBadge: React.FC<VerificationStatusBadgeProps> = ({ status, size = 'medium' }) => {
    const getStatusConfig = () => {
        switch (status) {
            case 'verified':
                return {
                    text: '✓ Verified',
                    backgroundColor: '#28a745',
                    color: '#fff',
                };
            case 'pending':
                return {
                    text: '⏳ Pending Verification',
                    backgroundColor: '#ffc107',
                    color: '#000',
                };
            case 'rejected':
                return {
                    text: '✕ Verification Failed',
                    backgroundColor: '#dc3545',
                    color: '#fff',
                };
            default:
                return {
                    text: 'Unknown',
                    backgroundColor: '#6c757d',
                    color: '#fff',
                };
        }
    };

    const config = getStatusConfig();
    const sizeStyles = size === 'small' ? styles.small : size === 'large' ? styles.large : styles.medium;

    return (
        <View style={[styles.badge, sizeStyles, { backgroundColor: config.backgroundColor }]}>
            <Text style={[styles.text, sizeStyles, { color: config.color }]}>{config.text}</Text>
        </View>
    );
};

const styles = StyleSheet.create({
    badge: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
        alignSelf: 'flex-start',
    },
    text: {
        fontWeight: '600',
    },
    small: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        fontSize: 12,
    },
    medium: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        fontSize: 14,
    },
    large: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        fontSize: 16,
    },
});

export default VerificationStatusBadge;
