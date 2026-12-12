import { act, renderHook } from '@testing-library/react';
import type { SaveResult } from './actions';
import { useAutosave } from './use-autosave';

vi.mock('./actions', () => ({}));

type Call = { expectedUpdatedAt: string; data: string };

function deferred() {
  let resolve!: (value: SaveResult) => void;
  const promise = new Promise<SaveResult>((r) => (resolve = r));
  return { promise, resolve };
}

describe('useAutosave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for typing to pause, then saves the latest edit once', async () => {
    const save = vi.fn<(input: Call) => Promise<SaveResult>>(async () => ({
      ok: true,
      updatedAt: 'v2',
    }));
    const { result } = renderHook(() => useAutosave(save, 'v1', 800));
    act(() => result.current.change('a'));
    act(() => result.current.change('ab'));
    expect(result.current.status).toBe('pending');
    await act(async () => vi.advanceTimersByTimeAsync(800));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ expectedUpdatedAt: 'v1', data: 'ab' });
    expect(result.current.status).toBe('saved');
  });

  it('sends edits made during a save afterwards, based on the new version', async () => {
    const first = deferred();
    const save = vi
      .fn<(input: Call) => Promise<SaveResult>>()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ ok: true, updatedAt: 'v3' });
    const { result } = renderHook(() => useAutosave(save, 'v1', 100));
    act(() => result.current.change('one'));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    act(() => result.current.change('two'));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(save).toHaveBeenCalledTimes(1); // still waiting for the first save
    await act(async () => first.resolve({ ok: true, updatedAt: 'v2' }));
    expect(save).toHaveBeenLastCalledWith({ expectedUpdatedAt: 'v2', data: 'two' });
    expect(result.current.status).toBe('saved');
  });

  it('stops on a conflict instead of overwriting newer work', async () => {
    const save = vi.fn(async (): Promise<SaveResult> => ({ ok: false, conflict: true }));
    const { result } = renderHook(() => useAutosave(save, 'v1', 100));
    act(() => result.current.change('mine'));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(result.current.status).toBe('conflict');
    act(() => result.current.change('more'));
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('keeps a failed edit so it can be retried', async () => {
    const save = vi
      .fn<(input: Call) => Promise<SaveResult>>()
      .mockResolvedValueOnce({ ok: false, error: 'offline' })
      .mockResolvedValueOnce({ ok: true, updatedAt: 'v2' });
    const { result } = renderHook(() => useAutosave(save, 'v1', 100));
    act(() => result.current.change('draft'));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(result.current.status).toBe('error');
    await act(async () => result.current.retry());
    expect(save).toHaveBeenLastCalledWith({ expectedUpdatedAt: 'v1', data: 'draft' });
    expect(result.current.status).toBe('saved');
  });

  it('uses a version from another action (rename) for the next save', async () => {
    const save = vi.fn<(input: Call) => Promise<SaveResult>>(async () => ({
      ok: true,
      updatedAt: 'v9',
    }));
    const { result } = renderHook(() => useAutosave(save, 'v1', 100));
    act(() => result.current.setVersion('v5'));
    act(() => result.current.change('x'));
    await act(async () => vi.advanceTimersByTimeAsync(100));
    expect(save).toHaveBeenCalledWith({ expectedUpdatedAt: 'v5', data: 'x' });
  });
});
