/**
 * Online delivery of an SOS. Never throws: the caller gets a result and decides on the SMS fallback.
 */
import NetInfo from '@react-native-community/netinfo';

import { SOSService } from './api/sos.service';
import { getDeviceId } from './deviceId';
import { makeRequestId } from './requestId';
import type { CreateSOSResponse } from './api/types';
import type { SOSFix } from './locationService';

export type OnlineSOSFailure = 'session' | 'unreachable' | 'server' | 'rejected';

export type OnlineSOSResult =
  | { ok: true; response: CreateSOSResponse }
  | { ok: false; failure: OnlineSOSFailure; statusCode: number };

/**
 * True when the phone is connected and the internet is not known to be unreachable.
 * isInternetReachable is null while unknown; then we try the POST anyway, because it fails
 * fast and the caller can fall back to SMS. If NetInfo itself fails we also try.
 */
export async function isInternetUsable(): Promise<boolean> {
  try {
    const state = await NetInfo.fetch();
    return !!state.isConnected && state.isInternetReachable !== false;
  } catch {
    return true;
  }
}

function classify(statusCode: number): OnlineSOSFailure {
  if (statusCode === 401 || statusCode === 403 || statusCode === 404) return 'session';
  if (!statusCode) return 'unreachable';
  if (statusCode >= 500 || statusCode === 429) return 'server';
  return 'rejected';
}

export async function sendOnlineSOS(args: {
  type: string;
  fix: SOSFix;
  subType?: string;
  description?: string;
}): Promise<OnlineSOSResult> {
  try {
    const deviceId = await getDeviceId();
    const request = SOSService.buildCreateRequest({
      type: args.type,
      fix: args.fix,
      deviceId,
      requestId: makeRequestId(),
      subType: args.subType,
      description: args.description,
    });
    const response = await SOSService.createSOS(request);
    return { ok: true, response };
  } catch (error: any) {
    const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 0;
    return { ok: false, failure: classify(statusCode), statusCode };
  }
}
