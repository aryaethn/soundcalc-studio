/** An element, once it is on the page (a route or a result may still be loading); null after `timeout` ms. */
export function waitFor<T extends Element = Element>(selector: string, timeout = 8000): Promise<T | null> {
  return new Promise((resolve) => {
    const started = performance.now()
    const look = () => {
      const element = document.querySelector<T>(selector)
      if (element) resolve(element)
      else if (performance.now() - started > timeout) resolve(null)
      else requestAnimationFrame(look)
    }
    look()
  })
}
