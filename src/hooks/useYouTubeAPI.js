import { useEffect, useState } from 'react';

let apiLoadPromise = null;

function loadYouTubeIFrameAPI() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) return apiLoadPromise;

  apiLoadPromise = new Promise((resolve, reject) => {
    const previousCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previousCallback === 'function') {
        previousCallback();
      }
      resolve(window.YT);
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        apiLoadPromise = null;
        reject(new Error('Failed to load the official YouTube IFrame Player API.'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

export function useYouTubeAPI() {
  const [ready, setReady] = useState(() => Boolean(typeof window !== 'undefined' && window.YT?.Player));
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    let mounted = true;
    loadYouTubeIFrameAPI()
      .then(() => {
        if (mounted) setReady(true);
      })
      .catch((err) => {
        if (mounted) setLoadError(err.message);
      });
    return () => {
      mounted = false;
    };
  }, []);

  return { ready, loadError };
}
