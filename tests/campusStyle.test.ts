import {describe,it,expect} from 'vitest';
import {CAMPUS_STYLES,parseCampusStyle} from '../src/world/campus/styles/CampusStyle';
describe('campus style registry',()=>{
  it('has stable unique IDs',()=>expect(CAMPUS_STYLES.map(s=>s.id)).toEqual(['classic','storybook']));
  it('preserves classic deep links and rejects unknown values',()=>{
    for(const value of [null,undefined,'','unknown','STORYBOOK'])expect(parseCampusStyle(value)).toBe('classic');
    expect(parseCampusStyle('storybook')).toBe('storybook');
  });
});
