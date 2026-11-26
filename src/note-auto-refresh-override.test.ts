import {
  describe,
  expect,
  it
} from 'vitest';

import { getNoteAutoRefreshOverride } from './note-auto-refresh-override.ts';

describe('getNoteAutoRefreshOverride', () => {
  it('should return null when the note has no frontmatter', () => {
    expect(getNoteAutoRefreshOverride(undefined, 'auto-refresh')).toBeNull();
    expect(getNoteAutoRefreshOverride(null, 'auto-refresh')).toBeNull();
  });

  it('should return null when the property name is empty', () => {
    expect(getNoteAutoRefreshOverride({ '': false }, '')).toBeNull();
  });

  it('should return null when the property is missing', () => {
    expect(getNoteAutoRefreshOverride({ other: false }, 'auto-refresh')).toBeNull();
  });

  it('should return null when the value is not a boolean', () => {
    expect(getNoteAutoRefreshOverride({ 'auto-refresh': 'false' }, 'auto-refresh')).toBeNull();
    expect(getNoteAutoRefreshOverride({ 'auto-refresh': 0 }, 'auto-refresh')).toBeNull();
    expect(getNoteAutoRefreshOverride({ 'auto-refresh': null }, 'auto-refresh')).toBeNull();
  });

  it('should return the boolean value of the property', () => {
    expect(getNoteAutoRefreshOverride({ 'auto-refresh': false }, 'auto-refresh')).toBe(false);
    expect(getNoteAutoRefreshOverride({ 'auto-refresh': true }, 'auto-refresh')).toBe(true);
  });

  it('should read the configured property name', () => {
    expect(getNoteAutoRefreshOverride({ 'auto-refresh': true, 'custom': false }, 'custom')).toBe(false);
  });
});
