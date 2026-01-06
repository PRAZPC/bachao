import { Link } from 'expo-router';

import {
  AuthPageLayout,
  AuthPageLayoutDescription,
  AuthPageLayoutForm,
  AuthPageLayoutHeading,
  AuthPageLayoutLogo,
  AuthPageLayoutSecondaryButton,
} from '@kit/auth';
import { Button, Text } from '@kit/ui';

import { LogoImage } from '../../../components/logo';
import { RegistrationStepper } from './registration/RegistrationStepper';

export default function SignUpPage() {
  return (
    <AuthPageLayout>
      <AuthPageLayoutLogo>
        <LogoImage />
      </AuthPageLayoutLogo>

      <AuthPageLayoutHeading>Create Your Account</AuthPageLayoutHeading>

      <AuthPageLayoutDescription>
        Complete the registration steps to join Bachao
      </AuthPageLayoutDescription>

      <AuthPageLayoutForm>
        <RegistrationStepper />
      </AuthPageLayoutForm>

      <AuthPageLayoutSecondaryButton>
        <Button variant={'link'} asChild>
          <Link className={'text-center'} href="/auth/sign-in">
            <Text>Already have an Account? Sign In.</Text>
          </Link>
        </Button>
      </AuthPageLayoutSecondaryButton>
    </AuthPageLayout>
  );
}
