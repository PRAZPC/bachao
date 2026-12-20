import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ApplicationDocumentCorrection } from '../profile/ApplicationDocumentCorrection';
import { RoleStatusAction } from '../profile/RoleStatusSheet';
import { uploadApplicationReplacement } from '../../app/services/applicationDocuments';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('../../app/services/applicationDocuments', () => ({ uploadApplicationReplacement: jest.fn() }));

const request = { id: 4, document_label: 'Medical ID / licence', note: 'Keep the full licence in the frame.', pending: true };
const image = { uri: 'file:///replacement.png', mimeType: 'image/png', fileSize: 100 };
const onChange = jest.fn();
let screen;

function action(label) {
  return screen.root.findAllByType(RoleStatusAction).find(node => node.props.label === label);
}
function text(value) {
  return screen.root.findAllByType(Text).some(node => node.props.children === value);
}
async function choose() {
  await act(async () => action('Choose replacement photo').props.onPress());
}
async function pressSend() {
  await act(async () => action('Send replacement').props.onPress());
}

beforeEach(() => {
  jest.clearAllMocks();
  act(() => { screen = create(<ApplicationDocumentCorrection request={request} offline={false} onChange={onChange} />); });
});
afterEach(() => act(() => screen.unmount()));

test('cancelling the picker returns to the open request without sending a file', async () => {
  ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({ canceled: true, assets: null });
  await choose();
  expect(text(request.note)).toBe(true);
  expect(action('Send replacement')).toBeUndefined();
  expect(uploadApplicationReplacement).not.toHaveBeenCalled();
});

test('the same selected photo can be retried after a failed upload', async () => {
  ImagePicker.launchImageLibraryAsync.mockResolvedValueOnce({ canceled: false, assets: [image] });
  uploadApplicationReplacement.mockRejectedValueOnce({ data: { detail: 'Could not save the replacement. Try again.' } })
    .mockResolvedValueOnce(undefined);
  await choose();
  await pressSend();
  expect(text('Could not save the replacement. Try again.')).toBe(true);
  expect(onChange).not.toHaveBeenCalled();
  await pressSend();
  expect(uploadApplicationReplacement.mock.calls).toEqual([[4, image.uri], [4, image.uri]]);
  expect(text('Your application is back in review.')).toBe(true);
  expect(onChange).toHaveBeenCalledTimes(1);
});
