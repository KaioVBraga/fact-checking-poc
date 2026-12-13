import { describe, expect, it } from 'vitest';
import { cueHash } from '@checagem/shared';
import { buildWindow, WINDOW_SIZE } from './caption-window';

const SVC = 'urn:tv3:service:x';

describe('buildWindow', () => {
  const feed = [
    { cueId: 'a', begin: 1, text: 'um' },
    { cueId: 'b', begin: 2, text: 'dois' },
    { cueId: 'c', begin: 3, text: 'três' },
    { cueId: 'd', begin: 4, text: 'quatro' },
  ];

  it('takes the last cues and hashes each with the service context', async () => {
    const window = await buildWindow(SVC, feed);
    expect(WINDOW_SIZE).toBe(3);
    expect(window.map((c) => c.text)).toEqual(['dois', 'três', 'quatro']);
    expect(window[0]).toEqual({ hash: await cueHash(SVC, 'dois'), text: 'dois', begin: 2 });
  });

  it('works with fewer cues than the window', async () => {
    expect(await buildWindow(SVC, feed.slice(0, 1))).toHaveLength(1);
    expect(await buildWindow(SVC, [])).toEqual([]);
  });
});
