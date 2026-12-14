import { encodeSMS } from '../../app/utils/smsEncoder';
import { normalizeReceiver, smsDraftRecipients } from '../../app/utils/smsReceiver';

test('a local medical smoke test hands a synthetic draft to the composer without any recipient', async () => {
  const composer = jest.fn().mockResolvedValue({ result: 'cancelled' });
  const configuredReceiver = normalizeReceiver('+1 202-555-0100');
  expect(configuredReceiver).toBe('+12025550100');
  const body = encodeSMS({
    type: 'Medical',
    subTypeKey: 'medical.cardiac_arrest',
    latitude: 27.7,
    longitude: 85.3,
    incidentId: 'SAMPLE',
  });
  await composer(smsDraftRecipients(configuredReceiver, true), body);
  expect(composer).toHaveBeenCalledWith([], 'SMS-M-tuutt49s4n-SAMPLE-03');
});

test('ordinary reporting still uses its configured gateway and refuses a missing recipient', () => {
  expect(smsDraftRecipients('+12025550100', false)).toEqual(['+12025550100']);
  expect(smsDraftRecipients(null, false)).toBeNull();
  expect(smsDraftRecipients(null, true)).toEqual([]);
});
