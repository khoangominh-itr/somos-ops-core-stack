/**
 * Lazily evaluates a callback function and caches the result.
 *
 * @template T - The type of the result.
 * @param {(...args: any[]) => T} callback - The callback function to be lazily evaluated.
 * @returns {(...args: any[]) => T} - A function that lazily evaluates the callback function and returns the result.
 */
export function lazy<T>(callback: (...args: any[]) => T) {
  let loaded = false;
  let result: T;

  return (...args: any[]) => {
    if (!loaded) {
      result = callback(...args);
      loaded = true;
    }
    return result;
  };
}
