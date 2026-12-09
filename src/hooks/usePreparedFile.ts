import { useEffect, useRef, useState } from 'react';

/**
 * Builds a file ahead of the tap that will share it: `prepare` runs when `inputKey` changes, and
 * the result (null while building, or when it fails) is ready for a click handler to use at once.
 */
export function usePreparedFile(prepare: () => Promise<File>, inputKey: string): File | null {
  const [file, setFile] = useState<File | null>(null);
  const latest = useRef(prepare);
  useEffect(() => {
    latest.current = prepare;
  }, [prepare]);
  useEffect(() => {
    let current = true;
    latest
      .current()
      .then((built) => {
        if (current) setFile(built);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [inputKey]);
  return file;
}
