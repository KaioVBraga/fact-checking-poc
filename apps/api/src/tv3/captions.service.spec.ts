import { CaptionsService } from './captions.service.js';
import { FIXTURE_VTT } from '../../test/fixtures.js';

describe('CaptionsService', () => {
  let service: CaptionsService;
  let emitted: string[];

  beforeEach(() => {
    service = new CaptionsService();
    service.load(FIXTURE_VTT);
    emitted = [];
    service.onCue((cue) => emitted.push(cue.id));
  });

  it('starts without subtitles until loaded', () => {
    expect(new CaptionsService().loaded).toBe(false);
    expect(service.loaded).toBe(true);
  });

  it('emits a cue once when the position enters it', () => {
    service.reportPosition(1.0);
    service.reportPosition(1.5);
    service.reportPosition(2.9);
    expect(emitted).toEqual(['c1']);
  });

  it('emits each new cue as playback moves on', () => {
    for (const t of [1, 2, 3, 4, 6, 7.5]) service.reportPosition(t);
    expect(emitted).toEqual(['c1', 'c2', 'c3']);
  });

  it('re-emits after a seek back', () => {
    service.reportPosition(4);
    service.reportPosition(1.5);
    expect(emitted).toEqual(['c2', 'c1']);
  });

  it('emits nothing in a gap, and re-emits the same cue after leaving and coming back', () => {
    service.reportPosition(1.5);
    service.reportPosition(6);
    service.reportPosition(1.5);
    expect(emitted).toEqual(['c1', 'c1']);
  });

  it('ignores positions that are not finite numbers', () => {
    service.reportPosition(Number.NaN);
    service.reportPosition(-1);
    expect(emitted).toEqual([]);
  });
});
