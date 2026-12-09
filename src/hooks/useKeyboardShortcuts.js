import { useEffect } from 'react';

function isEditableTarget(target) {
  if (!target) return false;
  const tag = target.tagName?.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return false;
}

/**
 * Global keyboard shortcuts for playback and layout modes.
 * Automatically ignores keystrokes when focus is inside inputs, textareas, or editable elements.
 */
export function useKeyboardShortcuts({
  enabled,
  onTogglePlay,
  onSeekBy,
  onToggleMute,
  onVolumeBy,
  onToggleFullscreen,
  onToggleTheater,
  onToggleFocus,
  onEscape,
}) {
  useEffect(() => {
    if (!enabled) return undefined;

    const handleKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      const key = e.key;

      if (key === ' ' || key === 'k' || key === 'K') {
        e.preventDefault();
        onTogglePlay?.();
      } else if (key === 'ArrowRight') {
        e.preventDefault();
        onSeekBy?.(5);
      } else if (key === 'ArrowLeft') {
        e.preventDefault();
        onSeekBy?.(-5);
      } else if (key === 'l' || key === 'L') {
        e.preventDefault();
        onSeekBy?.(10);
      } else if (key === 'j' || key === 'J') {
        e.preventDefault();
        onSeekBy?.(-10);
      } else if (key === 'ArrowUp') {
        e.preventDefault();
        onVolumeBy?.(10);
      } else if (key === 'ArrowDown') {
        e.preventDefault();
        onVolumeBy?.(-10);
      } else if (key === 'm' || key === 'M') {
        e.preventDefault();
        onToggleMute?.();
      } else if (key === 'f' && !e.shiftKey) {
        e.preventDefault();
        onToggleFullscreen?.();
      } else if (key === 'F' && e.shiftKey) {
        e.preventDefault();
        onToggleFocus?.();
      } else if (key === 't' || key === 'T') {
        e.preventDefault();
        onToggleTheater?.();
      } else if (key === 'Escape') {
        onEscape?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    enabled,
    onTogglePlay,
    onSeekBy,
    onToggleMute,
    onVolumeBy,
    onToggleFullscreen,
    onToggleTheater,
    onToggleFocus,
    onEscape,
  ]);
}
