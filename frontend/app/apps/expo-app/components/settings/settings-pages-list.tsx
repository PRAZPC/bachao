import React from 'react';

import { Link, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { FlatList, View, TouchableOpacity } from 'react-native';

import { Text } from '@kit/ui';

import { SignOutButton } from './sign-out-button';

type Page = {
  name: string;
  title: string;
  href: React.ComponentProps<typeof Link>['href'];
};

const pages: Page[] = [
  {
    name: 'application',
    title: 'Application',
    href: '/settings/application' as const,
  },
  {
    name: 'profile',
    title: 'Profile',
    href: '/settings/profile' as const,
  },
  {
    name: 'account',
    title: 'Account',
    href: '/settings/account' as const,
  },
];

export function SettingsPagesList() {
  const router = useRouter();

  const handleNavigate = (href: string) => {
    router.push(href);
  };

  return (
    <View className={'h-full w-full flex-1 flex-col space-y-8 p-4'}>
      <FlatList
        data={pages}
        ItemSeparatorComponent={() => (
          <View className={'h-px w-full bg-border'} />
        )}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => handleNavigate(item.href)}
            activeOpacity={0.7}
          >
            <View
              className={'h-14 w-full flex-row items-center justify-between px-4 py-2'}
              style={{ minHeight: 56 }}
            >
              <Text className={'text-lg'}>{item.title}</Text>
              <ChevronRight className={'h-5'} />
            </View>
          </TouchableOpacity>
        )}
      />

      <SignOutButton />
    </View>
  );
}
